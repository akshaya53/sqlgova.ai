import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export interface GeneratedSqlPlan {
  sql: string;
  explanation: string;
  queryType: string;
  tablesUsed: string[];
  isMutating: boolean;
  suggestedFollowUps: string[];
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add it in the Settings > Secrets panel.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function generateSqlFromNaturalLanguage(params: {
  question: string;
  databaseName: string;
  dialect: string;
  schemaText: string;
  conversationHistory?: Array<{ role: 'user' | 'assistant'; content: string }>;
  failedSqlContext?: { sql: string; error: string };
}): Promise<GeneratedSqlPlan> {
  const ai = getGeminiClient();

  const historyContext =
    params.conversationHistory && params.conversationHistory.length > 0
      ? `\nRecent conversation context:\n${params.conversationHistory
          .slice(-4)
          .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
          .join('\n')}\n`
      : '';

  const repairContext = params.failedSqlContext
    ? `\nThe user wants to fix a previous SQL error:\nPrevious SQL: ${params.failedSqlContext.sql}\nError Message: ${params.failedSqlContext.error}\n`
    : '';

  const prompt = `Database: ${params.databaseName} (running on SQLite-compatible execution engine; avoid dialect-specific syntax unsupported by standard SQLite such as ILIKE, TOP, or SHOW TABLES — use LIKE, LIMIT, and standard SQLite syntax).

Schema:
${params.schemaText}
${historyContext}${repairContext}
User Request:
${params.question}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction:
        'You are SQL Agent, an expert database engineer. Translate the user natural language question into a single accurate, clean SQL query for the provided schema. Always end the SQL query with a semicolon. Keep explanations concise (1-2 sentences). Provide 2 or 3 useful natural language follow-up questions grounded in the available tables.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          sql: {
            type: Type.STRING,
            description: 'Executable SQL query compatible with SQLite syntax.',
          },
          explanation: {
            type: Type.STRING,
            description: 'Plain-English explanation of what the query retrieves or calculates.',
          },
          queryType: {
            type: Type.STRING,
            description: 'One of SELECT, JOIN, AGGREGATE, FILTER, or MUTATION.',
          },
          tablesUsed: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Exact table names referenced by the query.',
          },
          isMutating: {
            type: Type.BOOLEAN,
            description: 'True if query modifies data or schema (INSERT, UPDATE, DELETE, DROP, ALTER).',
          },
          suggestedFollowUps: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2-3 concise follow-up questions the user might ask next.',
          },
        },
        required: [
          'sql',
          'explanation',
          'queryType',
          'tablesUsed',
          'isMutating',
          'suggestedFollowUps',
        ],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('The AI model returned an empty response.');
  }

  const parsed = JSON.parse(rawText) as GeneratedSqlPlan;
  if (!parsed.sql || typeof parsed.sql !== 'string') {
    throw new Error('The AI model did not return a valid SQL statement.');
  }

  return parsed;
}
