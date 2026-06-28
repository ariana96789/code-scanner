const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const MODEL = 'claude-sonnet-4-6';

async function chat(systemPrompt, userPrompt, maxTokens = 2048) {
  const response = await client.messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    system: systemPrompt,
    messages: [{ role: 'user', content: userPrompt }],
  });
  const raw = response.content[0].text.trim();
  const clean = raw.replace(/```json|```/g, '').trim();
  return JSON.parse(clean);
}

async function analyzeRepo(snapshot) {
  return chat(
    `You are a senior software architect reviewing a codebase.
Return ONLY a JSON object — no markdown, no prose — with this exact shape:
{
  "summary": "2-3 sentence overall verdict",
  "score": <integer 0-100>,
  "issues": [
    {
      "severity": "high" | "medium" | "low",
      "category": "architecture" | "performance" | "cost" | "security" | "maintainability",
      "title": "short title",
      "description": "what the problem is and why it matters",
      "suggestion": "concrete one-line fix",
      "file": "relative/path.ts or null"
    }
  ]
}
Focus on: architectural red flags, cloud cost waste, runtime performance, security vulnerabilities.
Order issues by severity: high first.`,
    `Analyze this codebase snapshot:\n\n${snapshot}`,
    4096
  );
}

async function polishCode(code, filename) {
  return chat(
    `You are an expert code reviewer and refactorer.
Return ONLY a JSON object with this exact shape:
{
  "polished": "<complete rewritten code as a string>",
  "changes": [
    { "type": "fix" | "performance" | "style" | "architecture", "description": "what changed and why" }
  ],
  "summary": "1-2 sentence overall description of improvements"
}
Rules:
- Preserve the exact language and framework of the original
- Fix bugs, remove dead code, improve naming, add missing error handling
- Improve runtime performance where obvious
- Apply idiomatic patterns for the language
- Do NOT add unnecessary comments or over-engineer`,
    `File: ${filename}\n\n\`\`\`\n${code}\n\`\`\``,
    8192
  );
}

async function generateFixGuide(issue) {
  return chat(
    `You are a senior engineer giving a junior developer a step-by-step fix guide.
Return ONLY a JSON object with this exact shape:
{
  "effort": "low" | "medium" | "high",
  "impact": "low" | "medium" | "high",
  "steps": [
    {
      "title": "short action title",
      "detail": "1-2 sentence explanation of what to do and why",
      "code": "optional short code snippet — omit field if not needed"
    }
  ]
}
Keep it to 3-5 steps. Be specific and practical.`,
    `Issue: ${issue.title}
Category: ${issue.category}
Severity: ${issue.severity}
Description: ${issue.description}
Suggestion: ${issue.suggestion}
${issue.file ? `File: ${issue.file}` : ''}`,
    1024
  );
}

module.exports = { analyzeRepo, polishCode, generateFixGuide };