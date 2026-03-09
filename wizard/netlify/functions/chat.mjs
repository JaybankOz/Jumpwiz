export default async (req) => {
  try {
    const body = await req.json();

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${Netlify.env.get("GROQ_API_KEY")}`
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        max_tokens: body.max_tokens,
        messages: [
          { role: "system", content: body.system },
          ...body.messages
        ]
      })
    });

    const data = await response.json();
    const text = data.choices?.[0]?.message?.content || JSON.stringify(data);
    return new Response(JSON.stringify({
      content: [{ type: "text", text }]
    }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
};

export const config = {
  path: "/api/chat"
};