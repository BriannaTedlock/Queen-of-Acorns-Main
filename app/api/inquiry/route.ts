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

const allowedGuestCounts = [
  "Under 25",
  "25-50",
  "51-100",
  "101-150",
  "151-200",
  "201+",
];

const allowedBarOnsite = [
  "Yes",
  "No",
];

const allowedBarDurations = [
  "1",
  "2",
  "3",
  "4",
  "5",
  "6+",
];

const allowedEventTypes = [
  "Public (Beverages for Purchase)",
  "Public (Beverages Included)",
  "Private (Beverages for Purchase)",
  "Private (Beverages Included)",
];

const allowedReferrals = [
  "Google/Search",
  "Instagram",
  "Facebook",
  "Wedding Website",
  "Vendor Referral",
  "Friend/Word of Mouth",
  "Other",
];

const allowedBarMenu = [
  "Liquor",
  "Beer",
  "Wine",
  "Specialty Cocktails",
  "Specialty Mocktails",
  "Frozen Drinks",
  "Coffee / Tea",
  "Hot Cocoa",
  "Soft Drinks",
];

const allowedAddons = [
  "Champagne Service",
  "Personalized Cups & Napkins",
  "Balloon Arrangements",
  "Floral Arrangements",
  "Glassware Rental",
  "Cocktail Tables Rental",
  "Furniture Rental",
];

function isValidSelection(
  value: unknown,
  allowed: string[]
): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= allowed.length &&
    value.every(
      item => typeof item === "string" && allowed.includes(item)
    ) &&
    new Set(value).size === value.length
  );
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

    // 2. Validate text field types
    const textFields = [
      "name",
      "email",
      "phone",
      "event_date",
      "guest_count",
      "venue",
      "bar_onsite",
      "bar_duration",
      "event_type",
      "referral",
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

    const name = String(data.name ?? "").trim();
    const email = String(data.email ?? "").trim();
    const phone = String(data.phone ?? "").trim();
    const eventDate = String(data.event_date ?? "").trim();
    const guestCount = String(data.guest_count ?? "").trim();
    const venue = String(data.venue ?? "").trim();
    const barOnsite = String(data.bar_onsite ?? "").trim();
    const barDuration = String(data.bar_duration ?? "").trim();
    const eventType = String(data.event_type ?? "").trim();
    const referral = String(data.referral ?? "").trim();
    const message = String(data.message ?? "").trim();
    const website = String(data.website ?? "").trim();
    const turnstileToken = String(data.turnstileToken ?? "");

    const barMenu = data.bar_menu ?? [];
    const addons = data.addons ?? [];

    // 3. Honeypot protection
    if (website) {
      console.warn("Blocked inquiry: honeypot triggered");

      return NextResponse.json({ success: true });
    }

    // 4. Required fields
    if (
      !name ||
      !email ||
      !guestCount ||
      !barOnsite ||
      !barDuration ||
      !eventType ||
      !referral ||
      !message
    ) {
      return NextResponse.json(
        { error: "Please complete all required fields." },
        { status: 400 }
      );
    }

    // 5. Field length limits
    if (
      name.length > 100 ||
      email.length > 254 ||
      phone.length > 30 ||
      venue.length > 250 ||
      eventDate.length > 10 ||
      message.length > 5000 ||
      /[\r\n]/.test(name)
    ) {
      return NextResponse.json(
        { error: "One or more fields contain invalid input." },
        { status: 400 }
      );
    }

    // 6. Email validation
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    // 7. Optional event date validation
    if (eventDate) {
      const parsedDate = new Date(`${eventDate}T00:00:00Z`);

      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(eventDate) ||
        Number.isNaN(parsedDate.getTime()) ||
        parsedDate.toISOString().slice(0, 10) !== eventDate
      ) {
        return NextResponse.json(
          { error: "Please enter a valid event date." },
          { status: 400 }
        );
      }
    }

    // 8. Validate dropdown and radio selections
    if (
      !allowedGuestCounts.includes(guestCount) ||
      !allowedBarOnsite.includes(barOnsite) ||
      !allowedBarDurations.includes(barDuration) ||
      !allowedEventTypes.includes(eventType) ||
      !allowedReferrals.includes(referral)
    ) {
      return NextResponse.json(
        { error: "One or more selections are invalid." },
        { status: 400 }
      );
    }

    // 9. Validate checkbox selections
    if (
      !isValidSelection(barMenu, allowedBarMenu) ||
      !isValidSelection(addons, allowedAddons)
    ) {
      return NextResponse.json(
        { error: "Invalid bar menu or add-on selection." },
        { status: 400 }
      );
    }

    // 10. Cloudflare Turnstile verification
    if (!turnstileToken || turnstileToken.length > 2048) {
      return NextResponse.json(
        { error: "Please complete the security verification." },
        { status: 403 }
      );
    }

    const isHuman = await verifyTurnstileToken(turnstileToken);

    if (!isHuman) {
      console.warn("Blocked inquiry: Turnstile verification failed");

      return NextResponse.json(
        {
          error: "Security verification failed. Please try again.",
        },
        { status: 403 }
      );
    }

    // 11. Build sanitized inquiry data
    // Only include approved fields in the email
    const inquiryData = {
      name,
      email,
      phone,
      event_date: eventDate,
      guest_count: guestCount,
      venue,
      bar_onsite: barOnsite,
      bar_duration: barDuration,
      event_type: eventType,
      referral,
      bar_menu: barMenu,
      addons,
      message,
    };

    // 12. Build HTML email
    const htmlPairs = Object.entries(inquiryData)
      .map(([key, value]) => {
        const cleanKey = key
          .replace(/_/g, " ")
          .replace(/\b\w/g, l => l.toUpperCase());

        const val = Array.isArray(value)
          ? value.length
            ? value.map(v => escapeHtml(v)).join(", ")
            : "N/A"
          : escapeHtml(value || "N/A").replace(/\n/g, "<br/>");

        return `
          <p>
            <strong>${escapeHtml(cleanKey)}:</strong> ${val}
          </p>
        `;
      })
      .join("");

    // 13. Build plain text email
    const textPairs = Object.entries(inquiryData)
      .map(([key, value]) => {
        const cleanKey = key
          .replace(/_/g, " ")
          .replace(/\b\w/g, l => l.toUpperCase());

        const val = Array.isArray(value)
          ? value.join(", ") || "N/A"
          : value || "N/A";

        return `${cleanKey}: ${val}`;
      })
      .join("\n");

    // 14. Create mail transporter
    const transporter = createMailer();

    // 15. Send inquiry email
    const info = await transporter.sendMail({
      from: process.env.EMAIL_USER,
      to: process.env.EMAIL_USER,
      replyTo: email,
      subject: `New Inquiry from ${name}`,
      text: `New Inquiry Received\n\n${textPairs}`,
      html: `
        <h2>New Inquiry Received</h2>
        ${htmlPairs}
      `,
    });

    return NextResponse.json({
      success: true,
      id: info.messageId,
    });

  } catch (err: unknown) {
    console.error("Inquiry error:", err);

    return NextResponse.json(
      {
        error: "Failed to submit inquiry. Please try again.",
      },
      { status: 500 }
    );
  }
}