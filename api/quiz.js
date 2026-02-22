// Vercel serverless function — keeps your API key server-side
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { entries } = req.body;
  if (!entries) {
    return res.status(400).json({ error: "Missing entries" });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "ANTHROPIC_API_KEY not configured" });
  }

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 1000,
        system: `You generate memory-review quizzes from work journal entries. Create exactly 5 questions that test recall of specific details, decisions, learnings, or follow-ups from the entries. Mix question types: some factual recall, some "what was the context for X", some "what did you decide about Y". Return ONLY a JSON array of objects with "question" and "answer" fields. No markdown fences, no preamble.`,
        messages: [
          {
            role: "user",
            content: `Here are my recent work journal entries:\n\n${entries}\n\nGenerate 5 quiz questions to test my recall.`,
          },
        ],
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      console.error("Anthropic API error:", data);
      return res.status(502).json({ error: "Anthropic API error" });
    }

    const text = data.content.map((block) => block.text || "").join("\n");
    const clean = text.replace(/```json|```/g, "").trim();
    const quiz = JSON.parse(clean);

    return res.status(200).json(quiz);
  } catch (err) {
    console.error("Quiz generation failed:", err);
    return res.status(500).json({ error: "Quiz generation failed" });
  }
}
