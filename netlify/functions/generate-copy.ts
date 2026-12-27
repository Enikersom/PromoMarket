import { GoogleGenAI } from "@google/genai";

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status, headers: JSON_HEADERS });
}

function getFriendlyGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(raw)) {
    return {
      status: 403,
      message:
        "Chave GEMINI_API_KEY inválida ou sem permissão. Verifique a variável de ambiente no painel do Netlify.",
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(raw)) {
    return {
      status: 429,
      message:
        "Limite de uso da API Gemini atingido no momento. Aguarde alguns instantes ou verifique o plano da chave.",
    };
  }
  if (/NOT_FOUND|404/i.test(raw)) {
    return {
      status: 404,
      message: "Modelo Gemini não encontrado. Tente novamente em instantes.",
    };
  }
  return {
    status: 500,
    message: "Não foi possível gerar o texto com IA agora. Tente novamente.",
  };
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: JSON_HEADERS });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Método não permitido." }, 405);
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return jsonResponse(
      {
        error:
          "A chave GEMINI_API_KEY não está configurada no Netlify. Adicione GEMINI_API_KEY nas variáveis de ambiente do site e faça um novo deploy.",
      },
      503
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Corpo da requisição inválido." }, 400);
  }

  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title) {
    return jsonResponse(
      { error: "Informe o nome do produto antes de gerar o texto com IA." },
      400
    );
  }

  const category = typeof body.category === "string" ? body.category.trim() : "Geral";
  const unit = typeof body.unit === "string" && body.unit.trim() ? body.unit.trim() : "un";
  const originalPrice = Number(body.originalPrice);
  const promoPrice = Number(body.promoPrice);

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });

  const prompt = `Você é um publicitário especialista em promoções atrativas de supermercado no Brasil.
Crie um texto chamativo para a oferta do produto:
- Produto: ${title}
- Categoria: ${category}
- Preço Original: R$ ${Number.isFinite(originalPrice) && originalPrice > 0 ? originalPrice.toFixed(2) : "não informado"}
- Preço Promocional: R$ ${Number.isFinite(promoPrice) && promoPrice > 0 ? promoPrice.toFixed(2) : "não informado"} por ${unit}`;

  try {
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      input: prompt,
      system_instruction:
        "Responda sempre em português do Brasil com textos curtos, diretos e persuasivos para ofertas de supermercado.",
      generation_config: {
        thinking_level: "minimal",
      },
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            headline: {
              type: "string",
              description: "Título chamativo curto com emojis de supermercado",
            },
            description: {
              type: "string",
              description: "Descrição persuasiva de 2 frases sobre qualidade, economia e urgência",
            },
            callToAction: {
              type: "string",
              description: "Chamada para ação curta (ex: Adicione ao carrinho agora!)",
            },
            suggestedBadge: {
              type: "string",
              description: "Badge curto (ex: 35% OFF SÓ HOJE)",
            },
          },
          required: ["headline", "description", "callToAction", "suggestedBadge"],
        },
      },
    });

    const rawText = interaction.output_text?.trim() || "";
    if (!rawText) {
      return jsonResponse({ error: "A IA retornou uma resposta vazia. Tente novamente." }, 502);
    }

    const parsed = JSON.parse(rawText);
    return jsonResponse(parsed, 200);
  } catch (err) {
    console.error("[netlify/functions/generate-copy] Erro:", err);
    const { status, message } = getFriendlyGeminiError(err);
    return jsonResponse({ error: message }, status);
  }
}
