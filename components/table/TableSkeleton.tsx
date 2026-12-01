import React from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const TableSkeleton = ({ columns = 4, rows = 5 }) => {
  return (
    <div>
      <div className="rounded-lg border border-neutral-200 shadow-sm overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {[...Array(columns)].map((_, i) => (
                <TableHead
                  key={`header-${i}`}
                  className="h-11 px-6 text-xs font-medium text-neutral-600 bg-neutral-100 border-b border-neutral-200"
                >
                  <div className="h-4 bg-neutral-200 dark:bg-neutral-700 rounded animate-skeleton motion-reduce:animate-none w-24" />
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody className="bg-white">
            {[...Array(rows)].map((_, rowIndex) => (
              <TableRow
                key={`row-${rowIndex}`}
                className="hover:bg-neutral-50/80 border-b border-neutral-100 last:border-none"
              >
                {[...Array(columns)].map((_, colIndex) => (
                  <TableCell
                    key={`cell-${rowIndex}-${colIndex}`}
                    className="px-6 py-3 text-sm text-neutral-700"
                  >
                    <div className="h-4 bg-neutral-200 dark:bg-neutral-700 rounded animate-skeleton motion-reduce:animate-none" />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between py-4 px-2">
        <div className="flex items-center gap-4 text-sm text-neutral-600">
          <div className="flex items-center gap-2">
            <div className="w-24 h-4 bg-neutral-200 dark:bg-neutral-700 rounded animate-skeleton motion-reduce:animate-none" />
            <div className="w-16 h-8 bg-neutral-200 dark:bg-neutral-700 rounded animate-skeleton motion-reduce:animate-none" />
          </div>
          <div className="w-32 h-4 bg-neutral-200 dark:bg-neutral-700 rounded animate-skeleton motion-reduce:animate-none" />
        </div>

        <div className="flex items-center gap-2">
          <div className="w-20 h-8 bg-neutral-200 dark:bg-neutral-700 rounded animate-skeleton motion-reduce:animate-none" />
          <div className="w-20 h-8 bg-neutral-200 dark:bg-neutral-700 rounded animate-skeleton motion-reduce:animate-none" />
        </div>
      </div>
    </div>
  );
};

export default TableSkeleton;
