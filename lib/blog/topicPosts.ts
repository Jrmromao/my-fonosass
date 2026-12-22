// Related blog posts per public activity topic (publicSlug in lib/publicTopics).
// The topic pages render these as "Leia também", connecting the activity
// library and the blog into topic clusters. Unit tests assert that every
// topic and post slug listed here exists.

import { getAllPosts, type BlogPost } from '@/lib/blog';

export const TOPIC_RELATED_POSTS: Record<string, string[]> = {
  'fonema-s': ['fonema-s-exercicios-terapia-fala'],
  'fonema-z': ['fonema-s-exercicios-terapia-fala'],
  'arquifonema-s': ['fonema-s-exercicios-terapia-fala'],
  'fonema-ch': ['fonema-s-exercicios-terapia-fala'],
  'fonema-r-forte': [
    'exercicios-de-fonema-r-para-fazer-em-casa',
    'fonemas-liquidos-tecnicas-avancadas',
  ],
  'fonema-r-fraco': [
    'exercicios-de-fonema-r-para-fazer-em-casa',
    'fonemas-liquidos-tecnicas-avancadas',
  ],
  'arquifonema-r': [
    'exercicios-de-fonema-r-para-fazer-em-casa',
    'fonemas-liquidos-tecnicas-avancadas',
  ],
  'encontro-r': [
    'exercicios-de-fonema-r-para-fazer-em-casa',
    'fonemas-liquidos-tecnicas-avancadas',
  ],
  'fonema-l': ['fonemas-liquidos-tecnicas-avancadas'],
  'encontro-l': ['fonemas-liquidos-tecnicas-avancadas'],
  'fonema-m': ['fonemas-nasais-exercicios-articulacao'],
  'fonema-n': ['fonemas-nasais-exercicios-articulacao'],
};

/** Posts for a topic, in the mapped order; unknown topics return []. */
export function getTopicRelatedPosts(topicSlug: string): BlogPost[] {
  const slugs = TOPIC_RELATED_POSTS[topicSlug];
  if (!slugs || slugs.length === 0) return [];
  const bySlug = new Map(getAllPosts().map((post) => [post.slug, post]));
  return slugs
    .map((slug) => bySlug.get(slug))
    .filter((post): post is BlogPost => post !== undefined);
}
