import { describe, expect, it } from "vitest";
import {
  buildContactNotificationPayload,
  buildPrayerNotificationPayload,
  escapeHtml,
} from "@/lib/email/format";
import {
  contactMessageFormSchema,
  prayerRequestFormSchema,
} from "@/lib/validators/pastoral";

describe("prayerRequestFormSchema (confidentiality & anonymity)", () => {
  it("accepts named optional fields when anonymous is unchecked", () => {
    const parsed = prayerRequestFormSchema.safeParse({
      is_anonymous: false,
      requester_name: "Sister Deborah Adewale",
      requester_email: "deborah@example.com",
      requester_phone: "+2348023456789",
      request_body:
        "Please agree with me in prayer for divine direction and peace in my family.",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.is_anonymous).toBe(false);
      expect(parsed.data.requester_name).toBe("Sister Deborah Adewale");
      expect(parsed.data.requester_email).toBe("deborah@example.com");
      expect(parsed.data.requester_phone).toBe("+2348023456789");
    }
  });

  it("strips requester_name, requester_email, and requester_phone to null when is_anonymous is true", () => {
    const parsed = prayerRequestFormSchema.safeParse({
      is_anonymous: true,
      requester_name: "Should Be Stripped",
      requester_email: "strip@example.com",
      requester_phone: "+2348011111111",
      request_body:
        "Pray for strength, healing, and spiritual renewal during this season.",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.is_anonymous).toBe(true);
      expect(parsed.data.requester_name).toBeNull();
      expect(parsed.data.requester_email).toBeNull();
      expect(parsed.data.requester_phone).toBeNull();
    }
  });

  it("rejects prayer requests shorter than 10 characters and malformed emails", () => {
    const tooShort = prayerRequestFormSchema.safeParse({
      is_anonymous: false,
      requester_name: "",
      requester_email: "",
      requester_phone: "",
      request_body: "Too short",
    });
    expect(tooShort.success).toBe(false);

    const badEmail = prayerRequestFormSchema.safeParse({
      is_anonymous: false,
      requester_name: "Brother Tunde",
      requester_email: "not-an-email",
      requester_phone: "",
      request_body: "Pray for my academic exams next week at the university.",
    });
    expect(badEmail.success).toBe(false);
  });
});

describe("contactMessageFormSchema", () => {
  it("normalizes blank optional sender_phone to null and trims required fields", () => {
    const parsed = contactMessageFormSchema.safeParse({
      sender_name: "  Chidi Okonkwo  ",
      sender_email: "chidi@example.com",
      sender_phone: "   ",
      subject: "Joining the Technical/Media Team",
      message_body:
        "Hello Pastorate, I recently relocated to Gbagada and would love to join the media team.",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.sender_name).toBe("Chidi Okonkwo");
      expect(parsed.data.sender_phone).toBeNull();
    }
  });

  it("rejects invalid sender email and short message body", () => {
    const parsed = contactMessageFormSchema.safeParse({
      sender_name: "Chidi",
      sender_email: "bad-email",
      sender_phone: "",
      subject: "Visit",
      message_body: "Hi",
    });

    expect(parsed.success).toBe(false);
  });
});

describe("Resend email formatting & XSS escaping helpers", () => {
  it("escapes unsafe HTML characters cleanly", () => {
    expect(escapeHtml(`<script>alert("x'&")</script>`)).toBe(
      "&lt;script&gt;alert(&quot;x&#39;&amp;&quot;)&lt;/script&gt;"
    );
  });

  it("masks anonymous requester identity and escapes HTML in prayer notification payload", () => {
    const payload = buildPrayerNotificationPayload({
      requester_name: "Private Person",
      requester_email: "private@example.com",
      requester_phone: "+2348000000000",
      is_anonymous: true,
      request_body: "Pray for protection <script>alert(1)</script>",
    });

    expect(payload.subject).toContain("Anonymous");
    expect(payload.html).toContain("Anonymous Member");
    expect(payload.html).not.toContain("Private Person");
    expect(payload.html).not.toContain("<script>");
    expect(payload.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(payload.html).toContain("NDPR Protected");
  });

  it("builds contact notification payload with replyTo and escaped markup", () => {
    const payload = buildContactNotificationPayload({
      sender_name: 'Oluwatobi "Tobi"',
      sender_email: "tobi@example.com",
      sender_phone: null,
      subject: "Inquiry <Important>",
      message_body: "Blessings to the parish & leadership.",
    });

    expect(payload.replyTo).toBe("tobi@example.com");
    expect(payload.subject).toBe("[Parish Contact] Inquiry <Important>");
    expect(payload.html).toContain("&quot;Tobi&quot;");
    expect(payload.html).toContain("Inquiry &lt;Important&gt;");
    expect(payload.html).toContain("Blessings to the parish &amp; leadership.");
  });
});
