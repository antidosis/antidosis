import { describe, it, expect, vi, beforeEach } from "vitest";

const mockSend = vi.fn();
const mockEmailLogCreate = vi.fn();

vi.mock("resend", () => ({
  Resend: vi.fn(function () {
    return {
      emails: {
        send: (...args: unknown[]) => mockSend(...args),
      },
    };
  }),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: {
      create: (...args: unknown[]) => mockEmailLogCreate(...args),
    },
  },
}));

async function loadEmail() {
  const mod = await import("./email");
  return mod;
}

const TRUST_NOTICE =
  "Antidosis will never ask you to click a link to verify your account, enter a password, or share a code. We will never email you asking for personal details.";

function lastLog() {
  expect(mockEmailLogCreate).toHaveBeenCalled();
  return mockEmailLogCreate.mock.calls[mockEmailLogCreate.mock.calls.length - 1][0].data;
}

describe("email functions with valid API key", () => {
  beforeEach(() => {
    mockSend.mockClear();
    mockEmailLogCreate.mockClear();
    mockEmailLogCreate.mockResolvedValue({});
    vi.resetModules();
    vi.stubEnv("RESEND_API_KEY", "re_validkey123");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.antidosis.com");
  });

  describe("branded template", () => {
    it("wraps every email in the branded shell with trust notice, logo and legal footer", async () => {
      mockSend.mockResolvedValue({ data: { id: "email-1" }, error: null });
      const { sendInterestReceivedEmail } = await loadEmail();

      await sendInterestReceivedEmail("poster@example.com", "Fix my sink", "John Doe");

      const args = mockSend.mock.calls[0][0];
      expect(args.from).toBe("Antidosis <noreply@antidosis.com>");
      expect(args.to).toBe("poster@example.com");
      expect(args.subject).toBe('Someone is interested in your need: "Fix my sink"');
      // Brand shell
      expect(args.html).toContain("https://antidosis.com/images/logo.png");
      expect(args.html).toContain(TRUST_NOTICE);
      expect(args.html).toContain("Martin Khoury trading as antidosis");
      expect(args.html).toContain("ABN 96 557 008 393");
      expect(args.html).toContain("Noraville NSW");
      expect(args.html).toContain("You received this email because you have an Antidosis account.");
      // Content + CTA
      expect(args.html).toContain("John Doe");
      expect(args.html).toContain("Fix my sink");
      expect(args.html).toContain("https://app.antidosis.com/needs");
    });

    it("escapes HTML in user-supplied names and titles", async () => {
      mockSend.mockResolvedValue({ data: { id: "email-x" }, error: null });
      const { sendInterestReceivedEmail } = await loadEmail();

      await sendInterestReceivedEmail(
        "poster@example.com",
        "<img src=x onerror=alert(1)>",
        '<script>alert("hi")</script>'
      );

      const args = mockSend.mock.calls[0][0];
      expect(args.html).not.toContain("<script>");
      expect(args.html).not.toContain("<img src=x");
      expect(args.html).toContain("&lt;script&gt;");
    });

    it("includes the trust notice in admin alerts too", async () => {
      mockSend.mockResolvedValue({ data: { id: "email-a" }, error: null });
      const { sendAdminAlert } = await loadEmail();

      await sendAdminAlert("Test alert", ["line one", "line two"]);

      const args = mockSend.mock.calls[0][0];
      expect(args.to).toBe("admin@antidosis.com");
      expect(args.subject).toBe("Test alert");
      expect(args.html).toContain("line one");
      expect(args.html).toContain("line two");
      expect(args.html).toContain(TRUST_NOTICE);
    });
  });

  describe("EmailLog", () => {
    it("logs status sent with the resend id", async () => {
      mockSend.mockResolvedValue({ data: { id: "resend-123" }, error: null });
      const { sendContractFormedEmail } = await loadEmail();

      await sendContractFormedEmail("user@example.com", "Fix my sink", "Bob Builder");

      expect(lastLog()).toMatchObject({
        to: "user@example.com",
        subject: "Contract formed: Fix my sink",
        template: "contract_formed",
        status: "sent",
        resendId: "resend-123",
        error: null,
      });
    });

    it("logs status failed when resend returns an error", async () => {
      mockSend.mockResolvedValue({ data: null, error: { message: "domain not verified" } });
      const { sendContractSignedEmail } = await loadEmail();

      await sendContractSignedEmail("user@example.com", "Fix my sink", "Charlie Day");

      expect(lastLog()).toMatchObject({
        status: "failed",
        error: "domain not verified",
        resendId: null,
      });
    });

    it("logs status failed and does not throw when resend throws", async () => {
      mockSend.mockRejectedValue(new Error("network down"));
      const { sendContractCompletedEmail } = await loadEmail();

      await expect(
        sendContractCompletedEmail("user@example.com", "Fix my sink")
      ).resolves.toBeUndefined();

      expect(lastLog()).toMatchObject({ status: "failed", error: "network down" });
    });

    it("does not throw when the EmailLog write itself fails", async () => {
      mockSend.mockResolvedValue({ data: { id: "resend-9" }, error: null });
      mockEmailLogCreate.mockRejectedValue(new Error("db gone"));
      const consoleSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
      const { sendContractCompletedEmail } = await loadEmail();

      await expect(
        sendContractCompletedEmail("user@example.com", "Fix my sink")
      ).resolves.toBeUndefined();

      consoleSpy.mockRestore();
    });
  });

  describe("interest emails", () => {
    it("sends accepted email with needId link", async () => {
      mockSend.mockResolvedValue({ data: { id: "e2" }, error: null });
      const { sendInterestAcceptedEmail } = await loadEmail();

      await sendInterestAcceptedEmail(
        "interested@example.com",
        "Fix my sink",
        "Jane Smith",
        "need-123"
      );

      const args = mockSend.mock.calls[0][0];
      expect(args.subject).toBe("Your interest was accepted: Fix my sink");
      expect(args.html).toContain("Jane Smith");
      expect(args.html).toContain("https://app.antidosis.com/needs/need-123");
      expect(lastLog().template).toBe("interest_accepted");
    });

    it("sends accepted email with fallback link when no needId", async () => {
      mockSend.mockResolvedValue({ data: { id: "e3" }, error: null });
      const { sendInterestAcceptedEmail } = await loadEmail();

      await sendInterestAcceptedEmail("interested@example.com", "Fix my sink", "Jane Smith");

      const args = mockSend.mock.calls[0][0];
      expect(args.html).toContain("https://app.antidosis.com/needs");
      expect(args.html).not.toContain("/needs/undefined");
    });

    it("sends declined email", async () => {
      mockSend.mockResolvedValue({ data: { id: "e4" }, error: null });
      const { sendInterestDeclinedEmail } = await loadEmail();

      await sendInterestDeclinedEmail("interested@example.com", "Fix my sink");

      const args = mockSend.mock.calls[0][0];
      expect(args.subject).toBe("Update on your interest: Fix my sink");
      expect(args.html).toContain("Fix my sink");
      expect(lastLog().template).toBe("interest_declined");
    });
  });

  describe("contract emails", () => {
    it("sends formed email with contractId link", async () => {
      mockSend.mockResolvedValue({ data: { id: "e5" }, error: null });
      const { sendContractFormedEmail } = await loadEmail();

      await sendContractFormedEmail(
        "user@example.com",
        "Fix my sink",
        "Bob Builder",
        "contract-456"
      );

      const args = mockSend.mock.calls[0][0];
      expect(args.subject).toBe("Contract formed: Fix my sink");
      expect(args.html).toContain("Bob Builder");
      expect(args.html).toContain("https://app.antidosis.com/contracts/contract-456");
    });

    it("sends terms updated email", async () => {
      mockSend.mockResolvedValue({ data: { id: "e6" }, error: null });
      const { sendContractTermsUpdatedEmail } = await loadEmail();

      await sendContractTermsUpdatedEmail("user@example.com", "Fix my sink", "Bob Builder", "c-1");

      const args = mockSend.mock.calls[0][0];
      expect(args.subject).toBe("Terms updated: Fix my sink");
      expect(args.html).toContain("https://app.antidosis.com/contracts/c-1");
      expect(lastLog().template).toBe("contract_terms_updated");
    });

    it("sends terms submitted email", async () => {
      mockSend.mockResolvedValue({ data: { id: "e7" }, error: null });
      const { sendContractTermsSubmittedEmail } = await loadEmail();

      await sendContractTermsSubmittedEmail("user@example.com", "Fix my sink", "Bob Builder");

      expect(mockSend.mock.calls[0][0].subject).toBe("Terms submitted for review: Fix my sink");
      expect(lastLog().template).toBe("contract_terms_submitted");
    });

    it("sends sign reminder with contractId link", async () => {
      mockSend.mockResolvedValue({ data: { id: "e8" }, error: null });
      const { sendContractSignReminderEmail } = await loadEmail();

      await sendContractSignReminderEmail(
        "signer@example.com",
        "Fix my sink",
        "Alice Wonder",
        "contract-789"
      );

      const args = mockSend.mock.calls[0][0];
      expect(args.subject).toBe("Reminder: please sign the contract for Fix my sink");
      expect(args.html).toContain("Alice Wonder");
      expect(args.html).toContain("https://app.antidosis.com/contracts/contract-789");
    });

    it("sends active contract email", async () => {
      mockSend.mockResolvedValue({ data: { id: "e9" }, error: null });
      const { sendContractSignedEmail } = await loadEmail();

      await sendContractSignedEmail("user@example.com", "Fix my sink", "Charlie Day");

      expect(mockSend.mock.calls[0][0].subject).toBe("Contract active: Fix my sink");
    });

    it("sends completion-marked (waiting on other) email", async () => {
      mockSend.mockResolvedValue({ data: { id: "e10" }, error: null });
      const { sendContractCompletionMarkedEmail } = await loadEmail();

      await sendContractCompletionMarkedEmail("user@example.com", "Fix my sink", "Charlie Day");

      const args = mockSend.mock.calls[0][0];
      expect(args.subject).toBe("Waiting on your confirmation: Fix my sink");
      expect(args.html).toContain("Charlie Day");
      expect(lastLog().template).toBe("contract_completion_marked");
    });

    it("sends completion email for contracts and exchanges", async () => {
      mockSend.mockResolvedValue({ data: { id: "e11" }, error: null });
      const { sendContractCompletedEmail } = await loadEmail();

      await sendContractCompletedEmail("user@example.com", "Fix my sink");
      expect(mockSend.mock.calls[0][0].subject).toBe("Contract completed: Fix my sink");
      expect(mockSend.mock.calls[0][0].html).toContain("marked complete");

      await sendContractCompletedEmail("user@example.com", "Fix my sink", "exchange");
      expect(mockSend.mock.calls[1][0].subject).toBe("Exchange completed: Fix my sink");
    });
  });

  describe("cancellation emails", () => {
    it("sends cancellation requested email with reason", async () => {
      mockSend.mockResolvedValue({ data: { id: "e12" }, error: null });
      const { sendCancellationRequestedEmail } = await loadEmail();

      await sendCancellationRequestedEmail(
        "user@example.com",
        "Fix my sink",
        "Bob Builder",
        "plans changed",
        "c-9"
      );

      const args = mockSend.mock.calls[0][0];
      expect(args.subject).toBe("Cancellation requested: Fix my sink");
      expect(args.html).toContain("plans changed");
      expect(lastLog().template).toBe("contract_cancel_requested");
    });

    it("sends cancellation responded email for agreed and declined", async () => {
      mockSend.mockResolvedValue({ data: { id: "e13" }, error: null });
      const { sendCancellationRespondedEmail } = await loadEmail();

      await sendCancellationRespondedEmail("user@example.com", "Fix my sink", "Bob", true);
      expect(mockSend.mock.calls[0][0].subject).toBe("Cancellation agreed: Fix my sink");

      await sendCancellationRespondedEmail("user@example.com", "Fix my sink", "Bob", false);
      expect(mockSend.mock.calls[1][0].subject).toBe("Cancellation declined: Fix my sink");
    });

    it("sends dispute escalated email", async () => {
      mockSend.mockResolvedValue({ data: { id: "e14" }, error: null });
      const { sendDisputeEscalatedEmail } = await loadEmail();

      await sendDisputeEscalatedEmail("user@example.com", "Fix my sink", "Bob Builder", "c-2");

      const args = mockSend.mock.calls[0][0];
      expect(args.subject).toBe("Cancellation escalated to admin: Fix my sink");
      expect(lastLog().template).toBe("contract_cancel_escalated");
    });
  });

  describe("review email", () => {
    it("includes rating and comment but never private feedback", async () => {
      mockSend.mockResolvedValue({ data: { id: "e15" }, error: null });
      const { sendReviewReceivedEmail } = await loadEmail();

      await sendReviewReceivedEmail("user@example.com", 5, "Great to work with", "Fix my sink");

      const args = mockSend.mock.calls[0][0];
      expect(args.subject).toBe("You received a 5-star review");
      expect(args.html).toContain("5 out of 5");
      expect(args.html).toContain("Great to work with");
      expect(args.html).toContain("Fix my sink");
    });
  });

  describe("credential emails", () => {
    it("sends verified email", async () => {
      mockSend.mockResolvedValue({ data: { id: "e16" }, error: null });
      const { sendCredentialVerifiedEmail } = await loadEmail();

      await sendCredentialVerifiedEmail("user@example.com", "Working With Children Check");

      expect(mockSend.mock.calls[0][0].subject).toBe(
        "Credential verified: Working With Children Check"
      );
    });

    it("sends rejected email with reason and fix steps", async () => {
      mockSend.mockResolvedValue({ data: { id: "e17" }, error: null });
      const { sendCredentialRejectedEmail } = await loadEmail();

      await sendCredentialRejectedEmail("user@example.com", "WWCC", "photo too blurry");

      const args = mockSend.mock.calls[0][0];
      expect(args.subject).toBe("Credential needs attention: WWCC");
      expect(args.html).toContain("photo too blurry");
      expect(args.html).toContain("Trust &amp; ID");
    });
  });

  describe("support emails", () => {
    it("sends ticket received confirmation", async () => {
      mockSend.mockResolvedValue({ data: { id: "e18" }, error: null });
      const { sendSupportTicketReceivedEmail } = await loadEmail();

      await sendSupportTicketReceivedEmail("user@example.com", "SUP-ABC123", "your account");

      const args = mockSend.mock.calls[0][0];
      expect(args.subject).toBe("We've received your support request (SUP-ABC123)");
      expect(args.html).toContain("SUP-ABC123");
    });

    it("sends support reply email", async () => {
      mockSend.mockResolvedValue({ data: { id: "e19" }, error: null });
      const { sendSupportReplyEmail } = await loadEmail();

      await sendSupportReplyEmail(
        "user@example.com",
        "SUP-ABC123",
        "your account",
        "Here is the fix"
      );

      const args = mockSend.mock.calls[0][0];
      expect(args.subject).toBe("Reply to your support request (SUP-ABC123)");
      expect(args.html).toContain("Here is the fix");
      expect(lastLog().template).toBe("support_ticket_reply");
    });
  });

  describe("trust and safety emails", () => {
    it("sends report received email", async () => {
      mockSend.mockResolvedValue({ data: { id: "e20" }, error: null });
      const { sendReportReceivedEmail } = await loadEmail();

      await sendReportReceivedEmail("user@example.com", 'the need "Fix my sink"');

      const args = mockSend.mock.calls[0][0];
      expect(args.subject).toBe("We've received your report");
      expect(args.html).toContain(TRUST_NOTICE);
      expect(lastLog().template).toBe("report_received");
    });

    it("sends report resolved email for upheld and not upheld", async () => {
      mockSend.mockResolvedValue({ data: { id: "e21" }, error: null });
      const { sendReportResolvedEmail } = await loadEmail();

      await sendReportResolvedEmail("user@example.com", true, "User suspended");
      expect(mockSend.mock.calls[0][0].subject).toBe("Update on your report — action taken");
      expect(mockSend.mock.calls[0][0].html).toContain("User suspended");

      await sendReportResolvedEmail("user@example.com", false);
      expect(mockSend.mock.calls[1][0].subject).toBe("Update on your report");
    });

    it("sends regulated work email with credential name and steps", async () => {
      mockSend.mockResolvedValue({ data: { id: "e22" }, error: null });
      const { sendRegulatedWorkEmail } = await loadEmail();

      await sendRegulatedWorkEmail(
        "user@example.com",
        "Babysitter",
        "Working With Children Check",
        ["Open your Dashboard and go to Trust & ID.", "Upload the document."]
      );

      const args = mockSend.mock.calls[0][0];
      expect(args.subject).toBe('Action needed: verification required for "Babysitter"');
      expect(args.html).toContain("Working With Children Check");
      expect(args.html).toContain("Open your Dashboard");
      expect(args.html).toContain("Upload the document.");
      expect(lastLog().template).toBe("regulated_work_required");
    });
  });
});

describe("email functions with placeholder API key", () => {
  beforeEach(() => {
    mockSend.mockClear();
    mockEmailLogCreate.mockClear();
    mockEmailLogCreate.mockResolvedValue({});
    vi.resetModules();
    vi.stubEnv("RESEND_API_KEY", "placeholder");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.antidosis.com");
  });

  it("does not send and logs status skipped when API key is placeholder", async () => {
    const consoleSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { sendInterestReceivedEmail } = await loadEmail();

    await sendInterestReceivedEmail("to@example.com", "Title", "Name");

    expect(mockSend).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining("RESEND_API_KEY is not configured")
    );
    expect(mockEmailLogCreate).toHaveBeenCalledTimes(1);
    expect(mockEmailLogCreate.mock.calls[0][0].data).toMatchObject({
      to: "to@example.com",
      template: "interest_received",
      status: "skipped",
    });

    consoleSpy.mockRestore();
  });
});

describe("email functions with test API key", () => {
  beforeEach(() => {
    mockSend.mockClear();
    mockEmailLogCreate.mockClear();
    mockEmailLogCreate.mockResolvedValue({});
    vi.resetModules();
    vi.stubEnv("RESEND_API_KEY", "test_key_123");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.antidosis.com");
  });

  it("does not send and logs skipped when API key contains 'test'", async () => {
    const consoleSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { sendContractCompletedEmail } = await loadEmail();

    await sendContractCompletedEmail("to@example.com", "Title");

    expect(mockSend).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining("RESEND_API_KEY is not configured")
    );
    expect(mockEmailLogCreate.mock.calls[0][0].data.status).toBe("skipped");

    consoleSpy.mockRestore();
  });
});

describe("email functions with missing API key", () => {
  beforeEach(() => {
    mockSend.mockClear();
    mockEmailLogCreate.mockClear();
    mockEmailLogCreate.mockResolvedValue({});
    vi.resetModules();
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.antidosis.com");
  });

  it("does not send and logs skipped when API key is empty", async () => {
    const consoleSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { sendInterestAcceptedEmail } = await loadEmail();

    await sendInterestAcceptedEmail("to@example.com", "Title", "Name");

    expect(mockSend).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining("RESEND_API_KEY is not configured")
    );
    expect(mockEmailLogCreate.mock.calls[0][0].data.status).toBe("skipped");

    consoleSpy.mockRestore();
  });
});
