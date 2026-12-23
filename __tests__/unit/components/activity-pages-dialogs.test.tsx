import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/jest-globals';
import React from 'react';

// Page uploads in both dialogs: one request per page, in name order, and a
// failed upload leaves nothing half-saved.

type ActionMock = jest.Mock<(...args: unknown[]) => Promise<unknown>>;
const mockCreateActivity: ActionMock = jest.fn();
const mockAddActivityPage: ActionMock = jest.fn();
const mockSubmitActivityForReview: ActionMock = jest.fn();

jest.mock('@/hooks/useCSRF', () => ({
  useCSRF: () => ({ csrfToken: 'tok' }),
}));
jest.mock('@/lib/actions/activity.action', () => ({
  createActivity: (...a: unknown[]) => mockCreateActivity(...a),
  addActivityPage: (...a: unknown[]) => mockAddActivityPage(...a),
  submitActivityForReview: (...a: unknown[]) =>
    mockSubmitActivityForReview(...a),
}));
// Radix Select needs pointer APIs jsdom lacks: a plain <select> stands in.
jest.mock('@/components/ui/select', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories can't use imports
  const React = require('react') as typeof import('react');
  // Typed as CallableFunction: babel-jest rejects named parameters in types
  // inside a mock factory.
  const Ctx = React.createContext<CallableFunction | null>(null);
  return {
    Select: ({
      children,
      onValueChange,
    }: {
      children: React.ReactNode;
      onValueChange?: CallableFunction;
    }) => <Ctx.Provider value={onValueChange ?? null}>{children}</Ctx.Provider>,
    SelectTrigger: ({ 'aria-label': label }: { 'aria-label'?: string }) => {
      const onChange = React.useContext(Ctx);
      return (
        <input
          aria-label={label}
          onChange={(e) => onChange?.(e.target.value)}
        />
      );
    },
    SelectValue: () => null,
    SelectContent: () => null,
    SelectGroup: () => null,
    SelectLabel: () => null,
    SelectItem: () => null,
  };
});

import { ActivityEditDialog } from '@/components/dashboard/ActivityEditDialog';
import { NewActivityDialog } from '@/components/dialogs/new-activity-dialog';

const json = (body: unknown, status = 200) =>
  Promise.resolve({
    ok: status < 400,
    status,
    json: () => Promise.resolve(body),
  } as Response);

// Content defaults to the name, so different names are different files
// (identical bytes are flagged as copies).
const png = (name: string, content = name) =>
  new File([Uint8Array.from(content, (c) => c.charCodeAt(0))], name, {
    type: 'image/png',
  });
const pickFiles = (input: HTMLInputElement, names: (string | File)[]) =>
  fireEvent.change(input, {
    target: { files: names.map((n) => (typeof n === 'string' ? png(n) : n)) },
  });
const fileInput = () =>
  document.querySelector('input[type="file"]') as HTMLInputElement;

const wrap = (ui: React.ReactElement) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>
  );
};

const fetchMock = jest.fn<typeof fetch>();
const calls: { url: string; method?: string; body?: BodyInit | null }[] = [];

beforeEach(() => {
  jest.clearAllMocks();
  calls.length = 0;
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});

describe('NewActivityDialog', () => {
  const createButton = () =>
    screen.getByRole('button', { name: 'Criar atividade' });

  const fillAndOpen = async (pages: (string | File)[]) => {
    wrap(<NewActivityDialog onSuccess={jest.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Nova atividade/ }));
    fireEvent.change(screen.getByLabelText('Nome'), {
      target: { value: 'Caça-palavras: animais' },
    });
    fireEvent.change(screen.getByLabelText('Descrição'), {
      target: { value: 'Encontre as palavras escondidas.' },
    });
    fireEvent.change(screen.getByLabelText('Categoria'), {
      target: { value: 'animais' },
    });
    pickFiles(fileInput(), pages);
    // Submit waits for the copy check.
    await waitFor(() => expect(createButton()).not.toBeDisabled());
  };

  beforeEach(() => {
    fetchMock.mockImplementation(async (url, init) => {
      calls.push({ url: String(url), method: init?.method });
      return json({ success: true });
    });
    mockCreateActivity.mockResolvedValue({
      success: true,
      activity: { id: 'draft-1' },
    });
    mockAddActivityPage.mockResolvedValue({ success: true });
    mockSubmitActivityForReview.mockResolvedValue({ success: true });
  });

  it('creates a draft, sends pages one by one in name order, then submits', async () => {
    await fillAndOpen(['pagina-10.png', 'pagina-2.png', 'pagina-1.png']);
    // Listed in upload order.
    expect(screen.getByText('1. pagina-1.png')).toBeTruthy();
    expect(screen.getByText('3. pagina-10.png')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Criar atividade' }));

    await waitFor(() =>
      expect(mockSubmitActivityForReview).toHaveBeenCalledWith('draft-1')
    );
    const sent = mockAddActivityPage.mock.calls.map(([fd]) => {
      const form = fd as FormData;
      return [form.get('activityId'), (form.get('file') as File).name];
    });
    expect(sent).toEqual([
      ['draft-1', 'pagina-1.png'],
      ['draft-1', 'pagina-2.png'],
      ['draft-1', 'pagina-10.png'],
    ]);
    // The metadata request carries no files.
    const created = mockCreateActivity.mock.calls[0][0] as FormData;
    expect(Array.from(created.values()).some((v) => v instanceof File)).toBe(
      false
    );
  });

  it('a failed page deletes the draft and says which page failed', async () => {
    mockAddActivityPage
      .mockResolvedValueOnce({ success: true })
      .mockResolvedValueOnce({ success: false, error: 'Arquivo inválido.' });
    await fillAndOpen(['01.png', '02.png', '03.png']);

    fireEvent.click(screen.getByRole('button', { name: 'Criar atividade' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Página 2 ("02.png"): Arquivo inválido. Nada foi salvo.'
    );
    expect(mockAddActivityPage).toHaveBeenCalledTimes(2);
    expect(mockSubmitActivityForReview).not.toHaveBeenCalled();
    expect(calls).toEqual([
      { url: '/api/admin/activities/draft-1', method: 'DELETE' },
    ]);
  });

  it('flags an identical file as a copy and sends nothing until it is removed', async () => {
    await fillAndOpen(['01.png', png('02.png', '01.png')]);

    expect(await screen.findByText('(cópia da página 1)')).toBeTruthy();
    fireEvent.click(createButton());
    expect(screen.getByRole('alert').textContent).toMatch(/repetidas/);
    expect(mockCreateActivity).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Remover 02.png' }));
    await waitFor(() => expect(createButton()).not.toBeDisabled());
    expect(screen.queryByText(/cópia da página/)).toBeNull();

    fireEvent.click(createButton());
    await waitFor(() =>
      expect(mockSubmitActivityForReview).toHaveBeenCalledWith('draft-1')
    );
    expect(mockAddActivityPage).toHaveBeenCalledTimes(1);
  });

  it('keeps two different files with the same name', async () => {
    await fillAndOpen([png('logo.png', 'a'), png('logo.png', 'b')]);

    expect(screen.queryByText(/cópia da página/)).toBeNull();
    fireEvent.click(createButton());
    await waitFor(() =>
      expect(mockSubmitActivityForReview).toHaveBeenCalledWith('draft-1')
    );
    expect(mockAddActivityPage).toHaveBeenCalledTimes(2);
  });

  it('adds to the list on each pick and removes a single file', async () => {
    await fillAndOpen(['01.png']);
    pickFiles(fileInput(), ['02.png']);

    expect(screen.getByText('1. 01.png')).toBeTruthy();
    expect(screen.getByText('2. 02.png')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remover 01.png' }));
    expect(screen.getByText('1. 02.png')).toBeTruthy();
    expect(screen.queryByText(/01\.png/)).toBeNull();
  });

  it('blocks more than 10 pages before sending anything', async () => {
    await fillAndOpen(Array.from({ length: 11 }, (_, i) => `${i}.png`));

    expect(screen.getByRole('alert').textContent).toMatch(/você escolheu 11/);
    fireEvent.click(screen.getByRole('button', { name: 'Criar atividade' }));
    expect(mockCreateActivity).not.toHaveBeenCalled();
  });
});

describe('ActivityEditDialog pages', () => {
  const activity = {
    id: 'a1',
    name: 'Atividade',
    description: 'Descrição longa o bastante',
    status: 'PUBLISHED',
  };
  let failUpload: number | null;

  beforeEach(() => {
    failUpload = null;
    let uploads = 0;
    fetchMock.mockImplementation(async (url, init) => {
      calls.push({ url: String(url), method: init?.method, body: init?.body });
      if (!init?.method) {
        return json({
          success: true,
          data: {
            status: 'PUBLISHED',
            pages: [
              {
                id: 'p1',
                name: '01.png',
                fileType: 'image/png',
                thumbnailUrl: 'https://s3/p1',
              },
              {
                id: 'p2',
                name: '02.pdf',
                fileType: 'application/pdf',
                thumbnailUrl: null,
              },
            ],
          },
        });
      }
      if (String(url).endsWith('/pages')) {
        uploads += 1;
        if (uploads === failUpload) {
          return json({ success: false, error: 'Arquivo inválido.' }, 400);
        }
        return json({ success: true, data: { fileId: `new-${uploads}` } });
      }
      return json({ success: true, data: {} });
    });
  });

  const open = async () => {
    const onSaved = jest.fn();
    wrap(
      <ActivityEditDialog
        activity={activity}
        onClose={jest.fn()}
        onSaved={onSaved}
      />
    );
    await screen.findByText('Página 2');
    return onSaved;
  };
  const posts = () => calls.filter((c) => c.method === 'POST');

  it('remove one, add one, send to review', async () => {
    const onSaved = await open();
    expect(screen.getByText('(2 de 10)')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Remover 01.png' }));
    expect(screen.getByText('Será removida')).toBeTruthy();
    pickFiles(fileInput(), ['03.png']);
    expect(screen.getByText('Nova')).toBeTruthy();
    expect(screen.getByText('(2 de 10)')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: /Enviar para revisão/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(posts().map((c) => c.url)).toEqual([
      '/api/admin/activities/a1/pages',
      '/api/admin/activities/a1/pages/apply',
    ]);
    expect((posts()[0].body as FormData).getAll('removing')).toEqual(['p1']);
    expect(JSON.parse(posts()[1].body as string)).toEqual({
      removeFileIds: ['p1'],
      addedCount: 1,
      sendToReview: true,
    });
    // Only pages changed: no metadata PATCH.
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false);
  });

  it('a failed upload removes the pages already sent and stays open', async () => {
    failUpload = 2;
    const onSaved = await open();

    pickFiles(fileInput(), ['04.png', '03.png']);
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(
      (await screen.findByText(/As páginas não foram alteradas/)).textContent
    ).toContain('"04.png"');
    expect(JSON.parse(posts()[2].body as string)).toEqual({
      removeFileIds: ['new-1'],
    });
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('flags identical new pages and blocks Salvar until one is removed', async () => {
    await open();

    pickFiles(fileInput(), ['03.png', png('04.png', '03.png')]);

    expect(await screen.findByText('Cópia de 03.png')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled();
    fireEvent.click(
      screen.getByRole('button', { name: 'Não adicionar 04.png' })
    );
    await waitFor(() => expect(screen.queryByText(/Cópia de/)).toBeNull());
    expect(screen.getByRole('button', { name: 'Salvar' })).not.toBeDisabled();
  });

  it('blocks going over 10 pages', async () => {
    await open();

    pickFiles(
      fileInput(),
      Array.from({ length: 9 }, (_, i) => `n${i}.png`)
    );

    expect(screen.getByText(/ficariam 11/)).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Salvar' }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
  });

  it('a live activity cannot be left without pages', async () => {
    await open();

    fireEvent.click(screen.getByRole('button', { name: 'Remover 01.png' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remover 02.pdf' }));

    expect(
      screen.getByText(
        'Uma atividade publicada precisa de pelo menos uma página.'
      )
    ).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Salvar' }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
  });
});
