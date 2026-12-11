import "server-only";

export async function sendEmail(
  email: string,
  subject: string,
  message: string,
  signal?: AbortSignal
) {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_SENDER_EMAIL;

  if (!apiKey || !senderEmail) {
    throw new Error("Missing Brevo configuration");
  }

  const response = await fetch(
    "https://api.brevo.com/v3/smtp/email",
    {
      method: "POST",
      signal,
      headers: {
        "api-key": apiKey,
        "Content-Type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender: {
          name: process.env.BREVO_SENDER_NAME,
          email: senderEmail,
        },
        to: [
          {
            email: email,
          },
        ],
        subject: subject,
        textContent: message,
      }),
    }
  );

  if (!response.ok) {
    throw new Error(`Brevo error: ${response.status}`);
  }

  return await response.json();
}
