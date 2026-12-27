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
    message: "Não foi possível gerar a receita com IA agora. Tente novamente.",
  };
}

interface IncomingPromo {
  title?: string;
  promoPrice?: number;
  unit?: string;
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

  let body: { promotions?: IncomingPromo[] } = {};
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Corpo da requisição inválido." }, 400);
  }

  const promos = Array.isArray(body.promotions) ? body.promotions.slice(0, 8) : [];
  const activePromosSummary = promos
    .filter((p) => p && typeof p.title === "string" && p.title.trim())
    .map((p) => {
      const price = Number(p.promoPrice);
      const formattedPrice = Number.isFinite(price) ? `R$ ${price.toFixed(2)}` : "";
      const unit = p.unit ? `/${p.unit}` : "";
      return formattedPrice ? `${p.title} (${formattedPrice}${unit})` : `${p.title}`;
    })
    .join(", ");

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });

  const prompt = activePromosSummary
    ? `Você é um Chef de Cozinha especialista em receitas econômicas usando produtos de supermercado. Com base nestas ofertas atuais: ${activePromosSummary}, monte 1 receita especial e super saborosa aproveitando o maior número possível desses ingredientes promocionais.`
    : "Você é um Chef de Cozinha especialista em receitas econômicas de supermercado no Brasil. Monte 1 receita prática, saborosa e acessível para o dia a dia.";

  try {
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      input: prompt,
      system_instruction:
        "Responda sempre em português do Brasil com instruções práticas, claras e apetitosas.",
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
            title: { type: "string", description: "Nome da receita apetitosa" },
            prepTime: { type: "string", description: "Ex: 25 min" },
            servings: { type: "string", description: "Ex: 4 porções" },
            description: { type: "string", description: "Breve descrição convidativa" },
            discountedIngredientsUsed: {
              type: "array",
              items: { type: "string" },
              description: "Ingredientes em oferta utilizados",
            },
            additionalIngredientsNeeded: {
              type: "array",
              items: { type: "string" },
              description: "Ingredientes básicos adicionais",
            },
            instructions: {
              type: "array",
              items: { type: "string" },
              description: "Passo a passo do modo de preparo",
            },
            estimatedCost: {
              type: "number",
              description: "Custo estimado total em reais",
            },
          },
          required: [
            "title",
            "prepTime",
            "servings",
            "description",
            "discountedIngredientsUsed",
            "additionalIngredientsNeeded",
            "instructions",
            "estimatedCost",
          ],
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
    console.error("[netlify/functions/suggest-recipes] Erro:", err);
    const { status, message } = getFriendlyGeminiError(err);
    return jsonResponse({ error: message }, status);
  }
}
