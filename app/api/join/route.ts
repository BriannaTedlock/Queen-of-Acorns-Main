import { NextResponse } from "next/server";
import { createMailer } from "@/lib/mailer";
import { verifyTurnstileToken } from "@/lib/verifyTurnstile";

export const runtime = "nodejs";

function escapeHtml(s: string) {
  return s.toString().replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]!));
}

const allowedPositions = [
  "Bartender",
  "Management",
  "Event Coordinator",
  "Social Media Coordinator",
  "Cocktail Curator",
];

const allowedFileTypes = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

export async function POST(req: Request) {
  try {
    const formData = await req.formData();

    const name = String(formData.get("name") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim();
    const phone = String(formData.get("phone") ?? "").trim();
    const position = String(formData.get("position") ?? "").trim();
    const message = String(formData.get("message") ?? "").trim();
    const website = String(formData.get("website") ?? "").trim();
    const turnstileToken = String(
      formData.get("turnstileToken") ?? ""
    );

    const resume = formData.get("resume");

    // 1. Honeypot protection
    if (website) {
      console.warn("Blocked join form: honeypot triggered");

      return NextResponse.json({ success: true });
    }

    // 2. Required field validation
    if (!name || !email || !phone || !position || !message) {
      return NextResponse.json(
        { error: "Please complete all required fields." },
        { status: 400 }
      );
    }

    // 3. Field length limits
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

    // 4. Email validation
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    // 5. Position validation
    if (!allowedPositions.includes(position)) {
      return NextResponse.json(
        { error: "Please select a valid position." },
        { status: 400 }
      );
    }

    // 6. Cloudflare Turnstile verification
    if (!turnstileToken || turnstileToken.length > 2048) {
      return NextResponse.json(
        { error: "Please complete the security verification." },
        { status: 403 }
      );
    }

    const isHuman = await verifyTurnstileToken(turnstileToken);

    if (!isHuman) {
      console.warn("Blocked join form: Turnstile verification failed");

      return NextResponse.json(
        {
          error: "Security verification failed. Please try again.",
        },
        { status: 403 }
      );
    }

    // 7. Resume validation
    if (!resume || typeof resume === "string" || resume.size === 0) {
      return NextResponse.json(
        { error: "Resume is required." },
        { status: 400 }
      );
    }

    if (!allowedFileTypes.includes(resume.type)) {
      return NextResponse.json(
        { error: "Resume must be a PDF, DOC, or DOCX file." },
        { status: 400 }
      );
    }

    const maxFileSize = 4 * 1024 * 1024;

    if (resume.size > maxFileSize) {
      return NextResponse.json(
        { error: "Resume must be smaller than 4MB." },
        { status: 400 }
      );
    }

    // 8. Prepare resume attachment
    const attachments = [
      {
        filename: resume.name || "resume.pdf",
        content: Buffer.from(await resume.arrayBuffer()),
      },
    ];

    // 9. Create mail transporter
    const transporter = createMailer();

    // 10. Send application to Queen of Acorns
    await transporter.sendMail({
      from: process.env.EMAIL_USER,
      to: process.env.EMAIL_USER,
      replyTo: email,
      subject: `New Team Application from ${name}`,
      text: `Name: ${name}
Email: ${email}
Phone: ${phone}
Position: ${position}

${message}`,
      html: `
        <h2>New Application Received</h2>
        <p><b>Name:</b> ${escapeHtml(name)}</p>
        <p><b>Email:</b> ${escapeHtml(email)}</p>
        <p><b>Phone:</b> ${escapeHtml(phone)}</p>
        <p><b>Position:</b> ${escapeHtml(position)}</p>
        <p><b>Message:</b> ${escapeHtml(message).replace(/\n/g, "<br/>")}</p>
      `,
      attachments,
    });

    // 11. Send confirmation to applicant
    try {
      await transporter.sendMail({
        from: process.env.EMAIL_USER,
        to: email,
        subject: "Thank you for applying to Queen of Acorns!",
        html: `
          <h2>Thank you, ${escapeHtml(name)}!</h2>
          <p>
            Your application for the
            <b>${escapeHtml(position)}</b>
            position has been received.
          </p>
          <p>
            We'll review your info and reach out if you're a good fit.
            <br/><br/>
            — Queen of Acorns Team
          </p>
        `,
      });
    } catch (err) {
      console.error("Applicant confirmation email failed:", err);
    }

    return NextResponse.json({ success: true });

  } catch (err: unknown) {
    console.error("Join form error:", err);

    return NextResponse.json(
      { error: "Failed to submit application. Please try again." },
      { status: 500 }
    );
  }
}