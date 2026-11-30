import Link from "next/link";

import { ArrowLeft } from "lucide-react";

import { EmailLink } from "@/components/email-link";

export const metadata = {
  title: "Privacy Policy",
  description:
    "Privacy policy for antidosis. Learn how we collect, use, store, and protect your personal information.",
  alternates: { canonical: "https://antidosis.com/privacy" },
  openGraph: {
    type: "website",
    locale: "en_AU",
    url: "https://antidosis.com/privacy",
    siteName: "antidosis",
    title: "Privacy Policy — antidosis",
    description: "How antidosis collects, uses, stores, and protects your personal information.",
  },
};

export default function PrivacyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 md:px-8 pb-20">
      <div className="py-6">
        <Link
          href="/"
          className="inline-flex items-center text-[13px] text-ash hover:text-gold transition-colors"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />$ cd ~/
        </Link>
      </div>

      <p className="text-[12px] text-ash mb-4">$ cat /etc/antidosis/privacy-policy.md</p>
      <h1 className="text-3xl font-bold mb-2 text-gold">Privacy Policy</h1>
      <p className="text-[13px] text-ash/70 mb-10">
        Last updated: 24 November 2026 &middot; Applies to the antidosis website and mobile
        application
      </p>

      <article className="space-y-10 text-[15px] text-parchment leading-relaxed">
        {/* ── 1. Introduction ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">1. Introduction</h2>
          <p className="mb-3">
            The antidosis platform (the &quot;Service&quot;) is operated by Martin Khoury trading as
            antidosis (ABN 96 557 008 393) (&quot;we&quot;, &quot;us&quot;, &quot;our&quot;),
            accessible via{" "}
            <Link href="https://www.antidosis.com" className="text-gold hover:underline">
              www.antidosis.com
            </Link>{" "}
            and the antidosis mobile application. On Google Play, the Service is published under the
            developer name hekaverse.
          </p>
          <p className="mb-3">
            This Privacy Policy explains how we collect, use, store, disclose, and protect your
            personal information when you use our Service. We are committed to protecting your
            privacy in accordance with the <em>Australian Privacy Principles</em> (APPs) contained
            in the <em>Privacy Act 1988</em> (Cth) and other applicable privacy laws.
          </p>
          <p>
            By using the Service, you consent to the collection, use, and disclosure of your
            personal information as described in this Privacy Policy. If you do not agree with this
            policy, please do not use the Service.
          </p>
        </section>

        {/* ── 2. Information We Collect ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">2. Information We Collect</h2>
          <p className="mb-3">
            We collect information that you provide directly to us, information generated
            automatically through your use of the Service, and information from third-party
            services.
          </p>

          <h3 className="text-base font-medium text-gold/90 mb-2 mt-4">
            2.1 Account and Authentication Information
          </h3>
          <ul className="list-disc pl-5 space-y-1 mb-4">
            <li>
              <strong>Email address</strong> — required for account creation and authentication
            </li>
            <li>
              <strong>Password</strong> — hashed and stored by our authentication provider
              (Supabase); we never store or access your plain-text password
            </li>
            <li>
              <strong>Full name</strong> — optional, displayed on your public profile
            </li>
            <li>
              <strong>Mobile phone number</strong> — optional at registration, but required and
              verified before posting, expressing interest, or messaging
            </li>
            <li>
              <strong>Email verification status</strong> — whether you have confirmed your email
              address
            </li>
            <li>
              <strong>Mobile verification status</strong> — whether you have verified your mobile
              number via SMS OTP
            </li>
          </ul>

          <h3 className="text-base font-medium text-gold/90 mb-2 mt-4">2.2 Profile Information</h3>
          <ul className="list-disc pl-5 space-y-1 mb-4">
            <li>
              <strong>Bio / description</strong> — optional text you provide about yourself
            </li>
            <li>
              <strong>Profile avatar / photo</strong> — optional image uploaded by you
            </li>
            <li>
              <strong>Location</strong> — suburb name (e.g., &quot;Terrigal&quot;) and optional
              precise latitude/longitude coordinates
            </li>
            <li>
              <strong>Public phone number</strong> — optional, visible to other users on your
              profile
            </li>
            <li>
              <strong>Private phone number</strong> — optional, stored for your records only, not
              visible to other users
            </li>
            <li>
              <strong>Social links</strong> — platform name and URL (e.g., LinkedIn, Instagram); you
              control whether each is public or private
            </li>
            <li>
              <strong>Skills</strong> — names and categories of skills you list
            </li>
            <li>
              <strong>Credentials</strong> — certificates, licenses, or ID documents you upload for
              verification (e.g., title, issuer, document number, expiry date, scanned images)
            </li>
            <li>
              <strong>Directory visibility preference</strong> — whether your profile appears in the
              public directory
            </li>
          </ul>

          <h3 className="text-base font-medium text-gold/90 mb-2 mt-4">
            2.3 Activity and Transaction Data
          </h3>
          <ul className="list-disc pl-5 space-y-1 mb-4">
            <li>
              <strong>Needs posted</strong> — titles, descriptions, categories, offer types, offer
              descriptions, estimated values, locations, deadlines, time estimates, required skills,
              and photos
            </li>
            <li>
              <strong>Acceptances / expressions of interest</strong> — messages you send when
              expressing interest in a need
            </li>
            <li>
              <strong>Contracts and direct agreements</strong> — titles, scope, terms, optional
              agreed cash amount, signatures, status updates, completion confirmations, cancellation
              requests and reasons, and escalation records. Direct invitations also store a hashed
              single-use token, expiry and optional recipient email until claimed
            </li>
            <li>
              <strong>Messages</strong> — content of messages sent through need discussions,
              contract discussions, relay channels, and direct messages
            </li>
            <li>
              <strong>Reviews and ratings</strong> — ratings (1-10), comments, and optional private
              feedback you submit about other users
            </li>
            <li>
              <strong>Reactions</strong> — emoji reactions to messages in channels and direct
              messages
            </li>
            <li>
              <strong>Blocks and friend connections</strong> — users you have blocked or friended
            </li>
          </ul>

          <h3 className="text-base font-medium text-gold/90 mb-2 mt-4">2.4 Payment Information</h3>
          <p className="mb-3">
            Using the exchange platform is <strong>free</strong> — we do not collect or store your
            credit card details or banking credentials. First-party mesh store orders (items marked
            &quot;sold by antidosis&quot;) are paid by PayID or bank transfer directly from your own
            bank — we never see or store your account login, card numbers, or balance; we only
            record the order itself (see 2.7) and match incoming transfers by order reference. If
            paid features are introduced in future, payments will be processed by a third-party
            payment processor and this policy will be updated beforehand. If you previously held a
            paid subscription (processed by Stripe), we retain only the processor&apos;s customer
            and subscription identifiers, and subscription status, for audit purposes.
          </p>

          <h3 className="text-base font-medium text-gold/90 mb-2 mt-4">
            2.5 Automatically Collected Information
          </h3>
          <ul className="list-disc pl-5 space-y-1 mb-4">
            <li>
              <strong>IP address</strong> — collected in server logs and audit logs for security and
              fraud prevention
            </li>
            <li>
              <strong>User agent string</strong> — browser/app version and operating system
              information
            </li>
            <li>
              <strong>Request paths and timestamps</strong> — for audit logging and rate limiting
            </li>
            <li>
              <strong>Push notification tokens</strong> — device identifiers and platform tokens
              stored on our servers so we can deliver push notifications to your registered devices
            </li>
          </ul>

          <h3 className="text-base font-medium text-gold/90 mb-2 mt-4">2.6 Uploaded Media</h3>
          <p className="mb-3">
            You may upload images (JPEG, PNG, WebP, GIF) and audio files (WebM, OGG, WAV, MP3) up to
            10MB per file. This includes need photos, offer photos, profile avatars, and credential
            documents. Files are scanned for valid type signatures (magic bytes) before storage.
          </p>
          <p>
            The mobile app may access your device <strong>camera</strong> to capture photos for
            profile avatars, need listings, and credential documents. Camera access is optional —
            you may also select existing photos from your device gallery.
          </p>
        </section>

        {/* ── 2.7 Mesh Store Orders ── */}
        <section>
          <h3 className="text-base font-medium text-gold/90 mb-2 mt-4">2.7 Mesh Store Orders</h3>
          <p className="mb-3">
            When you order an item marked &quot;sold by antidosis&quot; from the mesh store, we
            collect and store:
          </p>
          <ul className="list-disc pl-5 space-y-1 mb-3">
            <li>
              <strong>Mesh name</strong> — the name or callsign you choose to be flashed onto the
              device; this is broadcast publicly on the mesh network by design
            </li>
            <li>
              <strong>Delivery name and address</strong> — used only to ship your order and meet our
              consumer-law record-keeping obligations
            </li>
            <li>
              <strong>Order reference, item, and price snapshot</strong> — used to match your PayID
              or bank transfer to your order and to keep sales records
            </li>
            <li>
              <strong>Optional note</strong> — anything you add for us about the order
            </li>
          </ul>
          <p>
            Order records are visible to you (in your dashboard) and to platform administrators who
            fulfil orders. Your member ID (e.g. ANT-XXXXXX) is attached to each order so a person
            can be identified in support and dispute handling without exposing your email. Delivery
            details are never shown to other members.
          </p>
        </section>

        {/* ── 3. How We Use Your Information ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">3. How We Use Your Information</h2>
          <p className="mb-3">We use the information we collect for the following purposes:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              <strong>To operate the Service</strong> — matching users with complementary needs and
              offers, enabling messaging, facilitating contract formation, and calculating
              reputation scores
            </li>
            <li>
              <strong>To authenticate and secure your account</strong> — verifying your identity,
              preventing unauthorized access, and detecting suspicious activity
            </li>
            <li>
              <strong>To communicate with you</strong> — sending transactional emails and push
              notifications about your needs, acceptances, contracts, messages, and account activity
            </li>
            <li>
              <strong>To maintain trust and safety</strong> — verifying credentials, investigating
              disputes, enforcing our Terms of Service, and preventing fraud
            </li>
            <li>
              <strong>To improve the Service</strong> — analyzing usage patterns (using aggregated,
              de-identified data) to fix bugs and enhance features
            </li>
            <li>
              <strong>To comply with legal obligations</strong> — responding to lawful requests,
              preserving records for legal proceedings, and meeting regulatory requirements
            </li>
            <li>
              <strong>Legacy payments</strong> — Stripe is retained for legacy paid accounts only;
              the Service is free and no payment processing occurs
            </li>
          </ul>
        </section>

        {/* ── 4. Legal Basis for Processing ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">4. Legal Basis for Processing</h2>
          <p className="mb-3">
            Under the <em>Australian Privacy Principles</em>, we collect and handle your personal
            information based on the following grounds:
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              <strong>Consent</strong> — where you voluntarily provide information such as your bio,
              profile photo, skills, and social links
            </li>
            <li>
              <strong>Contractual necessity</strong> — information required to provide the Service,
              such as your email, need details, and contract data
            </li>
            <li>
              <strong>Legitimate interests</strong> — security measures, fraud prevention, audit
              logging, and service improvement
            </li>
            <li>
              <strong>Legal obligation</strong> — compliance with applicable laws, court orders, or
              regulatory requirements
            </li>
          </ul>
        </section>

        {/* ── 5. How We Share Your Information ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">5. How We Share Your Information</h2>
          <p className="mb-3">
            We do <strong>not</strong> sell, rent, or trade your personal information to third
            parties for marketing purposes.
          </p>
          <p className="mb-3">We share information only in the following circumstances:</p>

          <h3 className="text-base font-medium text-gold/90 mb-2 mt-4">5.1 With Other Users</h3>
          <p className="mb-3">
            By design, antidosis is a marketplace that connects people. The following information is
            visible to other users:
          </p>
          <ul className="list-disc pl-5 space-y-1 mb-4">
            <li>
              Your <strong>public profile</strong>: full name, avatar, bio, location (suburb),
              public phone number, skills, public social links, public credentials, reviews
              received, and open needs posted
            </li>
            <li>
              <strong>Business accounts only</strong>: your ABN and business badge are shown on your
              public profile and in the directory. ABNs provided by individual accounts (collected
              for ATO sharing-economy reporting) are never displayed publicly
            </li>
            <li>
              <strong>Audience size (individual accounts)</strong>: if you choose to list one, your
              audience size is shown on your public profile and in the directory so businesses can
              gauge promotion collaborations. It is never shown on business profiles
            </li>
            <li>
              <strong>Need details</strong>: everything you include in a need post (title,
              description, photos, offer details, location, required skills)
            </li>
            <li>
              <strong>Messages</strong>: content of messages you send in need discussions, contract
              discussions, relay channels, and direct messages
            </li>
            <li>
              <strong>Contract information</strong>: direct invitations reveal only the agreement
              title and creator before acceptance. After acceptance, scope, terms, signatures,
              messages and status are shared between the contract parties
            </li>
            <li>
              <strong>Redacted credential summaries</strong>: if you explicitly copy and paste one
              into a conversation, it can include the title, issuer, expiry and masked reference.
              Private documents and full document numbers are not included
            </li>
            <li>
              <strong>Reviews</strong>: ratings and public comments you leave about other users.
              Private feedback is visible only to its recipient and authorised trust-and-safety
              staff, not on the public profile
            </li>
          </ul>

          <h3 className="text-base font-medium text-gold/90 mb-2 mt-4">
            5.2 With Service Providers
          </h3>
          <p className="mb-3">
            We engage trusted third-party service providers to perform functions on our behalf.
            These providers have access to personal information only to the extent necessary to
            perform their services and are contractually bound to protect it:
          </p>
          <ul className="list-disc pl-5 space-y-1 mb-4">
            <li>
              <strong>Supabase</strong> — cloud database, authentication, and file storage. Data is
              stored on Supabase&apos;s infrastructure. Supabase is SOC 2 Type II compliant.
            </li>
            <li>
              <strong>Stripe</strong> (legacy, inactive) — Stripe is retained for legacy paid
              accounts only; the Service is free and no payment processing occurs. For legacy
              accounts, Stripe handles all payment card data. See{" "}
              <Link
                href="https://stripe.com/au/privacy"
                className="text-gold hover:underline"
                target="_blank"
              >
                Stripe&apos;s Privacy Policy
              </Link>
              .
            </li>
            <li>
              <strong>Twilio</strong> — Australian mobile-number verification. Twilio Verify
              processes your mobile number, verification codes and related delivery/security
              metadata to send and validate SMS one-time codes. See{" "}
              <Link
                href="https://www.twilio.com/en-us/legal/privacy"
                className="text-gold hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                Twilio&apos;s Privacy Policy
              </Link>
              .
            </li>
            <li>
              <strong>Resend</strong> — transactional email delivery (e.g., contract notifications,
              interest alerts). Resend processes your email address and message content. See{" "}
              <Link
                href="https://resend.com/legal/privacy-policy"
                className="text-gold hover:underline"
                target="_blank"
              >
                Resend&apos;s Privacy Policy
              </Link>
              .
            </li>
          </ul>

          <h3 className="text-base font-medium text-gold/90 mb-2 mt-4">
            5.3 For Legal and Safety Reasons
          </h3>
          <p>
            We may disclose your information if required by law, subpoena, court order, or other
            legal process, or if we believe in good faith that disclosure is necessary to protect
            our rights, property, or safety, or the rights, property, or safety of our users or the
            public.
          </p>
        </section>

        {/* ── 6. Data Storage and Security ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">6. Data Storage and Security</h2>
          <p className="mb-3">
            We take the security of your personal information seriously and implement appropriate
            technical and organisational measures to protect it.
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              <strong>Encryption in transit</strong> — all data transmitted between your device and
              our servers is protected using TLS 1.2+ (HTTPS)
            </li>
            <li>
              <strong>Encryption at rest</strong> — database and file storage are encrypted by our
              cloud provider (Supabase)
            </li>
            <li>
              <strong>Password security</strong> — passwords are hashed using bcrypt by Supabase
              Auth; we never store or access plain-text passwords
            </li>
            <li>
              <strong>Access controls</strong> — Row Level Security (RLS) on the database ensures
              users can only access their own data unless explicitly shared
            </li>
            <li>
              <strong>Rate limiting</strong> — API endpoints are rate-limited to prevent abuse and
              brute-force attacks
            </li>
            <li>
              <strong>Audit logging</strong> — security-relevant events (logins, contract signings,
              data modifications) are logged for fraud detection and investigation
            </li>
            <li>
              <strong>File validation</strong> — uploaded files are validated by content signature
              (magic bytes) before storage to prevent malicious uploads
            </li>
          </ul>
          <p className="mt-3">
            Despite these measures, no method of electronic storage or transmission over the
            Internet is 100% secure. We cannot guarantee absolute security.
          </p>
        </section>

        {/* ── 7. Data Retention and Deletion ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">7. Data Retention and Deletion</h2>
          <p className="mb-3">
            We retain your personal information for as long as your account is active or as long as
            necessary to provide the Service, comply with legal obligations, resolve disputes, and
            enforce our agreements.
          </p>
          <ul className="list-disc pl-5 space-y-1 mb-3">
            <li>
              <strong>Active accounts</strong> — data is retained indefinitely while your account
              remains active
            </li>
            <li>
              <strong>Deleted needs and contracts</strong> — when you delete a need, associated
              acceptances and messages are removed. Contract records may be retained in an
              anonymised form for dispute resolution and legal compliance
            </li>
            <li>
              <strong>Account deletion</strong> — see <em>How to delete your account</em> below.
              Upon deletion your account and associated personal data are removed or irreversibly
              anonymised; some records may be kept longer where required by law or for legitimate
              business purposes (e.g., anonymised transaction records for fraud prevention)
            </li>
            <li>
              <strong>Notifications and community activity</strong> — the dashboard inbox displays
              notifications for 30 days before moving them to an archive; Relay activity is shown
              for 30 days. Archiving does not delete the underlying safety or contract record
            </li>
            <li>
              <strong>Audit logs</strong> — retained for 12 months for security and compliance
              purposes
            </li>
          </ul>
          <h2 className="text-lg font-semibold text-gold mb-3">How to delete your account</h2>
          <ol className="list-decimal pl-5 space-y-1 mb-3">
            <li>
              <strong>In the app or on the website (fastest)</strong> — sign in, go to your
              Dashboard, scroll to the <strong>Delete account</strong> section, and confirm. Your
              account is deleted immediately.
            </li>
            <li>
              <strong>By email</strong> — send a request from your registered email address to{" "}
              <EmailLink email="privacy@antidosis.com" className="text-gold hover:underline">
                privacy@antidosis.com
              </EmailLink>{" "}
              with the subject &quot;Account deletion&quot;. We will verify your identity and
              complete the deletion within 30 days.
            </li>
          </ol>
          <p className="mb-3">
            <strong>What is deleted:</strong> your identity documents (credentials), skills, social
            links, notifications, push notification device tokens, and uploaded images (avatar and
            identity documents). Your auth login is destroyed and can no longer be used.
          </p>
          <p>
            <strong>What is kept (anonymised):</strong> your profile becomes &quot;Deleted
            User&quot;, and your handle, stored signatures and outstanding invitations are removed.
            Needs, messages, reviews and contract records remain attached to that tombstone so the
            other party&apos;s history stays intact. Free-text content may still contain personal
            information you or another user chose to include; contact us if you need that content
            reviewed. Contract records may be retained for fraud prevention, dispute resolution and
            legal compliance; audit logs are retained for up to 12 months.
          </p>
          <p>
            To request deletion of any other personal data, contact us at{" "}
            <EmailLink email="privacy@antidosis.com" className="text-gold hover:underline">
              privacy@antidosis.com
            </EmailLink>
            .
          </p>
        </section>

        {/* ── 8. Your Rights ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">8. Your Rights</h2>
          <p className="mb-3">
            Under the <em>Australian Privacy Principles</em>, you have the following rights
            regarding your personal information:
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              <strong>Access</strong> — you can request a copy of the personal information we hold
              about you
            </li>
            <li>
              <strong>Correction</strong> — you can update or correct your profile information at
              any time through your dashboard or by contacting us
            </li>
            <li>
              <strong>Deletion</strong> — you can request deletion of your account and personal
              data, subject to legal retention requirements
            </li>
            <li>
              <strong>Complaint</strong> — if you believe we have breached the APPs, you can lodge a
              complaint with us or with the{" "}
              <em>Office of the Australian Information Commissioner</em> (OAIC)
            </li>
          </ul>
          <p className="mt-3">
            To exercise any of these rights, contact us at{" "}
            <EmailLink email="privacy@antidosis.com" className="text-gold hover:underline">
              privacy@antidosis.com
            </EmailLink>
            . We will respond within 30 days.
          </p>
        </section>

        {/* ── 9. Cookies and Tracking ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">
            9. Cookies and Tracking Technologies
          </h2>
          <p className="mb-3">
            We use essential cookies and similar technologies for the following purposes:
          </p>
          <ul className="list-disc pl-5 space-y-1 mb-3">
            <li>
              <strong>Authentication</strong> — maintaining your login session via Supabase Auth
              cookies
            </li>
            <li>
              <strong>Security</strong> — preventing cross-site request forgery (CSRF) attacks
            </li>
          </ul>
          <p className="mb-3">
            We <strong>do not</strong> use:
          </p>
          <ul className="list-disc pl-5 space-y-1 mb-3">
            <li>Third-party advertising cookies</li>
            <li>Social media tracking pixels</li>
            <li>Analytics tracking (Google Analytics, Mixpanel, etc.)</li>
            <li>Cross-site tracking technologies</li>
          </ul>
          <p>Your browsing activity on antidosis is not tracked across other websites.</p>
        </section>

        {/* ── 10. Push Notifications ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">10. Push Notifications</h2>
          <p className="mb-3">
            The antidosis mobile app may send push notifications to your device to alert you about:
          </p>
          <ul className="list-disc pl-5 space-y-1 mb-3">
            <li>New expressions of interest on your needs</li>
            <li>Contract status updates and signature reminders</li>
            <li>New messages in direct conversations</li>
            <li>Account security alerts</li>
          </ul>
          <p className="mb-3">
            Push notification device tokens are registered through the Capacitor Push Notifications
            plugin and stored on our servers with your profile and device platform. They are deleted
            when you delete your account. You can disable push notifications through your device
            settings.
          </p>
        </section>

        {/* ── 11. Children&apos;s Privacy ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">11. Children&apos;s Privacy</h2>
          <p>
            The Service is not intended for use by children under the age of 18. We do not knowingly
            collect personal information from children. If you are a parent or guardian and believe
            your child has provided us with personal information, please contact us immediately at{" "}
            <EmailLink email="privacy@antidosis.com" className="text-gold hover:underline">
              privacy@antidosis.com
            </EmailLink>
            . If we become aware that we have collected personal information from a child without
            parental consent, we will take steps to delete that information.
          </p>
        </section>

        {/* ── 12. International Data Transfers ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">12. International Data Transfers</h2>
          <p>
            Our service providers (Supabase, Stripe, Twilio, Resend) may store and process your
            information in countries outside of Australia, including the United States. By using the
            Service, you consent to the transfer of your information to these countries. We ensure
            that such transfers are protected by appropriate safeguards, including contractual
            commitments from our service providers to protect your data in accordance with this
            Privacy Policy and applicable laws.
          </p>
        </section>

        {/* ── 13. Changes to This Policy ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">
            13. Changes to This Privacy Policy
          </h2>
          <p>
            We may update this Privacy Policy from time to time to reflect changes in our practices,
            technology, legal requirements, or Service features. We will notify you of material
            changes by posting the updated policy on this page with a revised &quot;Last
            updated&quot; date and, where appropriate, by email or in-app notification. Your
            continued use of the Service after any changes constitutes acceptance of the revised
            policy.
          </p>
        </section>

        {/* ── 14. Contact Us ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">14. Contact Us</h2>
          <p className="mb-3">
            If you have any questions, concerns, or requests regarding this Privacy Policy or our
            handling of your personal information, please contact us:
          </p>
          <div className="pl-4 border-l-2 border-leather/30">
            <p>
              <strong>Email:</strong>{" "}
              <EmailLink email="privacy@antidosis.com" className="text-gold hover:underline">
                privacy@antidosis.com
              </EmailLink>
            </p>
            <p>
              <strong>Entity:</strong> Martin Khoury trading as antidosis (ABN 96 557 008 393)
            </p>
            <p>
              <strong>Website:</strong>{" "}
              <Link href="https://www.antidosis.com" className="text-gold hover:underline">
                www.antidosis.com
              </Link>
            </p>
          </div>
          <p className="mt-3 text-[13px]">
            If you are not satisfied with our response, you may lodge a complaint with the{" "}
            <Link
              href="https://www.oaic.gov.au/"
              className="text-gold hover:underline"
              target="_blank"
            >
              Office of the Australian Information Commissioner
            </Link>
            .
          </p>
        </section>

        <p className="text-[13px] text-ash/50 pt-6 border-t border-leather/10">
          Last updated: 24 November 2026
        </p>
      </article>
    </div>
  );
}
