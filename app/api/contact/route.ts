// app/api/contact/route.ts
import { NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { verifyTurnstileToken } from "@/lib/verifyTurnstile";

export const runtime = "nodejs";

const isProd = process.env.NODE_ENV === "production";

function required(name: string, val?: string) {
  if (!val) throw new Error(`Missing env: ${name}`);
  return val;
}

const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 465,
  secure: true,
  auth: {
    user: required("EMAIL_USER", process.env.EMAIL_USER),
    pass: required("EMAIL_PASS", process.env.EMAIL_PASS),
  },
  ...(process.env.ALLOW_INSECURE_TLS_DEV === "true" && !isProd
    ? { tls: { rejectUnauthorized: false } }
    : {}),
});

function escapeHtml(s: string) {
  return s.toString().replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]!));
}

export async function POST(req: Request) {
  try {
    // 1. Parse request
    const data = await req.json().catch(() => null);

    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return NextResponse.json(
        { error: "Invalid request." },
        { status: 400 }
      );
    }

    // 2. Validate field types
    const textFields = [
      "name",
      "email",
      "phone",
      "message",
      "website",
      "turnstileToken",
    ];

    if (
      textFields.some(
        key => data[key] !== undefined && typeof data[key] !== "string"
      )
    ) {
      return NextResponse.json(
        { error: "Invalid form input." },
        { status: 400 }
      );
    }

    // 3. Extract form values
    const name = String(data.name ?? "").trim();
    const email = String(data.email ?? "").trim();
    const phone = String(data.phone ?? "").trim();
    const message = String(data.message ?? "").trim();
    const website = String(data.website ?? "").trim();
    const turnstileToken = String(data.turnstileToken ?? "");

    // 4. Honeypot protection
    if (website) {
      console.warn("Blocked contact form: honeypot triggered");

      return NextResponse.json({ success: true });
    }

    // 5. Required field validation
    if (!email || !message) {
      return NextResponse.json(
        { error: "Please provide your email and message." },
        { status: 400 }
      );
    }

    // 6. Field length restrictions
    if (
      name.length > 100 ||
      email.length > 254 ||
      phone.length > 30 ||
      message.length > 5000 ||
      /[\r\n]/.test(name)
    ) {
      return NextResponse.json(
        { error: "One or more fields contain invalid input." },
        { status: 400 }
      );
    }

    // 7. Email validation
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    // 8. Cloudflare Turnstile verification
    if (!turnstileToken || turnstileToken.length > 2048) {
      return NextResponse.json(
        { error: "Please complete the security verification." },
        { status: 403 }
      );
    }

    const isHuman = await verifyTurnstileToken(turnstileToken);

    if (!isHuman) {
      console.warn("Blocked contact form: Turnstile verification failed");

      return NextResponse.json(
        {
          error: "Security verification failed. Please try again.",
        },
        { status: 403 }
      );
    }

    // 9. Build sanitized HTML email
    const html = `
      <h2>New Contact Message</h2>

      <p>
        <strong>Name:</strong>
        ${escapeHtml(name) || "N/A"}
      </p>

      <p>
        <strong>Email:</strong>
        ${escapeHtml(email)}
      </p>

      <p>
        <strong>Phone:</strong>
        ${escapeHtml(phone) || "N/A"}
      </p>

      <p>
        <strong>Message:</strong><br/>
        ${escapeHtml(message).replace(/\n/g, "<br/>")}
      </p>
    `;

    // 10. Build plain text email
    const text = `
New Contact Message

Name: ${name || "N/A"}
Email: ${email}
Phone: ${phone || "N/A"}

Message:
${message}
    `.trim();

    // 11. Send email only after successful verification
    const info = await transporter.sendMail({
      from: `"Queen of Acorns" <${process.env.EMAIL_USER}>`,
      to: [
        "queenofacorns@yahoo.com",
        "brokenbone01@gmail.com",
      ],
      replyTo: email,
      subject: `New Contact Form Message from ${name || "No Name"}`,
      text,
      html,
    });

    // 12. Return success
    return NextResponse.json({
      success: true,
      id: info.messageId,
    });

  } catch (err: unknown) {
    console.error("Contact form error:", err);

    return NextResponse.json(
      {
        error: "Failed to send message. Please try again.",
      },
      { status: 500 }
    );
  }
}