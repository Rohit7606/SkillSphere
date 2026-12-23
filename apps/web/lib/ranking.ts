export type Candidate = {
  id: string;
  bio: string | null;
  skills: string[] | null;
  reputationScore: number | null;
  name: string | null;
};

export async function rank(
  gig: { title: string; description: string },
  people: Candidate[],
  token?: string,
  request = fetch,
) {
  const fallback = () => ({
    source: people.length ? 'reputation' : 'empty',
    recommendations: [...people]
      .sort((a, b) => (b.reputationScore ?? 0) - (a.reputationScore ?? 0) || a.id.localeCompare(b.id))
      .slice(0, 5),
  });
  if (!people.length || !token) return fallback();
  try {
    const res = await request(
      'https://router.huggingface.co/hf-inference/models/sentence-transformers/all-MiniLM-L6-v2/pipeline/sentence-similarity',
      {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(5000),
        body: JSON.stringify({
          inputs: {
            source_sentence: gig.title + '. ' + gig.description,
            sentences: people.map((p) => (p.bio ?? '') + ' Skills: ' + (p.skills ?? []).join(', ')),
          },
        }),
      },
    );
    if (!res.ok) return fallback();
    const scores: unknown = await res.json();
    // Cosine similarity may be negative. Never mix partial model results with reputation.
    if (
      !Array.isArray(scores) ||
      scores.length !== people.length ||
      !scores.every((s) => typeof s === 'number' && Number.isFinite(s) && Math.abs(s) <= 1)
    )
      return fallback();
    return {
      source: 'semantic',
      recommendations: people
        .map((p, i) => ({ ...p, similarity: Number(scores[i]) }))
        .sort((a, b) => b.similarity - a.similarity || a.id.localeCompare(b.id))
        .slice(0, 5),
    };
  } catch {
    return fallback();
  }
}
