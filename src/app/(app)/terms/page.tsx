import Link from "next/link";

import { ArrowLeft } from "lucide-react";

import { EmailLink } from "@/components/email-link";

export const metadata = {
  title: "Terms of Service",
  description:
    "Terms of service for antidosis. Read the rules, responsibilities, and legal agreements governing use of our platform.",
  alternates: { canonical: "https://antidosis.com/terms" },
  openGraph: {
    type: "website",
    locale: "en_AU",
    url: "https://antidosis.com/terms",
    siteName: "antidosis",
    title: "Terms of Service — antidosis",
    description: "The rules, responsibilities, and legal agreements governing use of antidosis.",
  },
};

export default function TermsPage() {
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

      <p className="text-[12px] text-ash mb-4">$ cat /etc/antidosis/terms-of-service.md</p>
      <h1 className="text-3xl font-bold mb-2 text-gold">Terms of Service</h1>
      <p className="text-[13px] text-ash/70 mb-10">
        Last updated: 1 December 2026 &middot; Please read these terms carefully before using
        antidosis
      </p>

      <article className="space-y-10 text-[15px] text-parchment leading-relaxed">
        {/* ── 1. Agreement to Terms ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">1. Agreement to Terms</h2>
          <p className="mb-3">
            These Terms of Service (&quot;Terms&quot;) constitute a legally binding agreement
            between you and <strong>Martin Khoury trading as antidosis (ABN 96 557 008 393)</strong>{" "}
            (&quot;we&quot;, &quot;us&quot;, &quot;our&quot;, or &quot;antidosis&quot;) governing
            your access to and use of the antidosis platform, including our website at{" "}
            <Link href="https://www.antidosis.com" className="text-gold hover:underline">
              www.antidosis.com
            </Link>{" "}
            and the antidosis mobile application (collectively, the &quot;Service&quot;).
          </p>
          <p className="mb-3">
            By creating an account, accessing, or using the Service, you agree to be bound by these
            Terms and our{" "}
            <Link href="/privacy" className="text-gold hover:underline">
              Privacy Policy
            </Link>
            . If you do not agree to these Terms, you must not access or use the Service.
          </p>
          <p>
            We may modify these Terms at any time. We will notify you of material changes by posting
            the updated Terms on this page with a revised &quot;Last updated&quot; date and, where
            appropriate, by email or in-app notification. Your continued use of the Service after
            changes constitutes acceptance of the revised Terms.
          </p>
        </section>

        {/* ── 2. Description of Service ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">2. Description of Service</h2>
          <p className="mb-3">
            Antidosis is a community marketplace for reciprocal exchange. The Service enables users
            to:
          </p>
          <ul className="list-disc pl-5 space-y-1 mb-3">
            <li>
              Post &quot;needs&quot; — descriptions of services, items, or assistance they require
            </li>
            <li>
              Specify &quot;offers&quot; — what they are willing to provide in exchange (services,
              items, or monetary value)
            </li>
            <li>
              Express interest in other users&apos; needs and communicate through the platform
            </li>
            <li>Form exchange contracts linked to a marketplace need</li>
            <li>
              Create direct agreements without a public listing, invite another person privately,
              negotiate terms, sign, complete and review them
            </li>
            <li>Build reputation through a review and rating system</li>
            <li>Participate in community relay channels and direct messaging</li>
          </ul>
          <p>
            <strong>Important:</strong> Antidosis is a platform that connects users. We do not
            provide the services, items, or exchanges listed on the platform, nor do we guarantee
            the quality, safety, legality, or availability of any exchange. We are not a party to
            any contract or agreement formed between users through the Service. Under the Australian
            Consumer Law, consumer guarantees for any goods or services exchanged are owed by the
            user who supplies them — not by Antidosis.
          </p>
          <h3 className="text-base font-semibold text-parchment mt-6 mb-3">Business accounts</h3>
          <p className="mb-3">
            Any user may flag their account as a <strong>business account</strong> (for example a
            sole trader, tradesperson, or local company). Business accounts:
          </p>
          <ul className="list-disc pl-5 space-y-1 mb-3">
            <li>
              Must provide an Australian Business Number (ABN), which is validated and displayed on
              their public profile and in the directory alongside a business badge
            </li>
            <li>
              Use the same posting, contract, and review features as everyone else — reviews and
              ratings apply equally to businesses
            </li>
            <li>
              May have their legal name and ABN recorded on exchange contracts formed through the
              Service
            </li>
          </ul>
          <p>
            <strong>Payments between users:</strong> where a business or any user agrees a monetary
            payment as part of an exchange, that payment is arranged and made directly between the
            parties. Antidosis never holds, transfers, or guarantees funds, and payment terms are
            recorded in the contract for the parties&apos; own records.
          </p>
          <h3 className="text-base font-semibold text-parchment mt-6 mb-3">
            Creators, influencers &amp; promotion deals
          </h3>
          <p className="mb-3">
            Individual users may list an <strong>audience size</strong> and social links on their
            profile so businesses can gauge promotion and review collaborations. Promo / Review
            exchanges (for example a free meal, product, or cash in exchange for a post or review)
            are ordinary exchanges between the parties:
          </p>
          <ul className="list-disc pl-5 space-y-1 mb-3">
            <li>
              The agreed exchange (product, meal, or payment) is recorded in the contract terms and
              delivered directly between the parties — never through Antidosis
            </li>
            <li>The same review and reputation system applies to creators and businesses alike</li>
            <li>
              Creators are responsible for complying with Australian consumer law and the AANA Code
              of Ethics regarding disclosure of sponsored content
            </li>
          </ul>
        </section>

        {/* ── 3. Eligibility ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">3. Eligibility</h2>
          <p className="mb-3">
            You must be at least <strong>18 years of age</strong> to create an account and use the
            Service. By registering, you represent and warrant that:
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>You are at least 18 years old</li>
            <li>You have the legal capacity to enter into binding contracts</li>
            <li>
              You will comply with these Terms and all applicable local, state, national, and
              international laws
            </li>
            <li>
              You have not previously been banned from the Service or similar platforms for
              violations of terms of service
            </li>
          </ul>
          <p className="mt-3">
            During our trial period, the Service is focused on the{" "}
            <strong>Central Coast, NSW, Australia</strong> region. Users outside this region may
            have limited functionality.
          </p>
        </section>

        {/* ── 4. User Accounts ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">4. User Accounts and Security</h2>
          <p className="mb-3">
            To use most features of the Service, you must register for an account. You agree to:
          </p>
          <ul className="list-disc pl-5 space-y-1 mb-3">
            <li>
              Provide accurate, current, and complete information during registration and keep it
              updated
            </li>
            <li>
              Maintain the security of your account credentials and not share them with any third
              party
            </li>
            <li>Notify us immediately of any unauthorized access to or use of your account</li>
            <li>Accept responsibility for all activities that occur under your account</li>
          </ul>
          <p className="mb-3">
            <strong>Mobile verification:</strong> posting needs, expressing interest in needs, and
            messaging other users requires a verified Australian mobile number. This is an anti-scam
            measure — accounts suspended for violations cannot re-enter with a new email address
            using the same phone number.
          </p>
          <p className="mb-3">
            <strong>Email safety:</strong> genuine Antidosis emails only ever point you to{" "}
            <Link href="https://www.antidosis.com" className="text-gold hover:underline">
              antidosis.com
            </Link>
            . We will never ask you to click a link to verify your account, enter your password, or
            share a verification code. Any message asking for those is not from us — do not click
            it, and report it to us.
          </p>
          <p>
            We reserve the right to suspend or terminate your account if any information provided
            during registration or thereafter proves to be inaccurate, false, or misleading.
          </p>
        </section>

        {/* ── 5. User Conduct ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">
            5. User Conduct and Prohibited Activities
          </h2>
          <p className="mb-3">
            You agree not to use the Service for any unlawful purpose or in any way that could
            damage, disable, overburden, or impair the Service. Specifically, you must not:
          </p>
          <ul className="list-disc pl-5 space-y-1 mb-3">
            <li>
              Post false, misleading, fraudulent, or deceptive content, including fake needs,
              offers, or credentials
            </li>
            <li>
              Harass, bully, intimidate, threaten, or discriminate against any user or group of
              users
            </li>
            <li>
              Solicit or engage in illegal activities, including the sale of illegal goods or
              services
            </li>
            <li>
              Circumvent or attempt to circumvent the platform&apos;s payment, contract, or review
              systems
            </li>
            <li>
              Impersonate any person or entity, or falsely state or otherwise misrepresent your
              affiliation with a person or entity
            </li>
            <li>
              Upload viruses, malware, or other harmful code, or attempt to gain unauthorized access
              to the Service or its systems
            </li>
            <li>
              Scrape, crawl, spider, or use any automated means to access the Service without our
              express written permission
            </li>
            <li>Collect or harvest personal information of other users without their consent</li>
            <li>
              Post content that infringes intellectual property rights, including copyright,
              trademark, or trade secret rights
            </li>
            <li>
              Manipulate reviews, ratings, or reputation scores, including posting fake reviews or
              coercing others to post positive reviews
            </li>
            <li>Use the Service to transmit unsolicited commercial messages (spam)</li>
          </ul>
          <p className="mb-3">
            <strong>Prohibited content and items.</strong> The following are never permitted on
            Antidosis, whether posted as a need, an offer, a giveaway, a store listing, a directory
            profile, a relay message, or a direct agreement — regardless of their legality outside
            the platform:
          </p>
          <ul className="list-disc pl-5 space-y-1 mb-3">
            <li>
              <strong>Weapons and dangerous items</strong> — firearms, gun parts, ammunition,
              airsoft or gel blasters, knives designed or carried as weapons, tasers, pepper spray,
              batons, crossbows, explosives, and fireworks
            </li>
            <li>
              <strong>Drugs and paraphernalia</strong> — illegal drugs, prescription or
              pharmacist-only medication offered without a prescription, and drug paraphernalia
            </li>
            <li>
              <strong>Sexual services and adult content</strong> — offers or requests for sexual
              services, escort or &ldquo;companionship&rdquo; arrangements, solicitation, and
              pornographic or sexually explicit images, descriptions, or links
            </li>
            <li>
              <strong>Stolen, counterfeit, or unsafe goods</strong> — stolen property, serial
              numbers removed or defaced, counterfeit or pirated goods, and recalled or dangerous
              products
            </li>
            <li>
              <strong>Age-restricted sales</strong> — alcohol, tobacco, vapes, and nicotine products
              (we cannot verify age on the platform)
            </li>
            <li>
              <strong>Live animals</strong> — buying, selling, or trading animals; free rehoming
              giveaways are welcome but must follow NSW desexing, microchipping, and welfare rules
            </li>
            <li>
              <strong>Human remains, body parts, and biological material</strong>
            </li>
            <li>
              <strong>Personal documents and data</strong> — passports, licences, Medicare cards,
              bank or identity details, and sale or transfer of online accounts
            </li>
            <li>
              <strong>Hazardous materials</strong> — industrial chemicals, asbestos, and other
              dangerous substances outside a licensed, professional context
            </li>
            <li>
              <strong>Gambling</strong> — lottery tickets, betting or bookmaking services, and
              gaming machines
            </li>
            <li>
              <strong>Anything illegal to sell or supply in NSW or Australia</strong>, and any
              regulated service offered without the verified credential our platform requires
              (licensed trades, working with children or vulnerable people, security work, and the
              like — see the regulated-work rules below)
            </li>
          </ul>
          <p className="mb-3">
            If you see any of these, report the post or profile — the report form has
            &ldquo;Prohibited item&rdquo; and &ldquo;Sexual services or adult content&rdquo;
            options. Prohibited-content reports are prioritised in the review queue, and posting any
            of the above is severe abuse: content is removed and the account may be banned
            immediately, including at the mobile-number and IP level.
          </p>
          <p className="mb-3">
            We reserve the right to investigate and take appropriate legal action against anyone who
            violates these provisions, including removing content, suspending or terminating
            accounts, and reporting violations to law enforcement authorities.
          </p>
          <p className="mb-3">
            <strong>Severe abuse and lifetime bans:</strong> for severe abuse — scams or fraud,
            threats or violence, illegal activity, or attempting to evade a ban (including
            re-registering with a new email address or phone number) — we may impose a{" "}
            <strong>lifetime ban</strong>. Enforcement may be applied at the account, mobile-number,
            device or IP-address level, and a mobile number linked to a banned account cannot be
            used to verify a new one.
          </p>
          <p>
            <strong>Reports and trust points:</strong> reporting is how the community keeps itself
            safe, and it is accounted for. Reports that are productive — accurate, made in good
            faith, and helpful to the trust &amp; safety review — earn trust points for the
            reporter. Reports that are false, abusive, or filed to harass another user lose trust
            points, and repeated misuse may restrict your ability to file reports or use the
            Service.
          </p>
        </section>

        {/* ── 6. Needs, Offers, and Acceptances ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">
            6. Needs, Offers, and Acceptances
          </h2>
          <p className="mb-3">
            When you post a need on the Service, you create a public listing that other users can
            view and respond to. When you express interest in another user&apos;s need, you are
            initiating a potential exchange relationship.
          </p>
          <p className="mb-3">
            <strong>You acknowledge and agree that:</strong>
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              Posting a need or expressing interest does not create a binding contract. A binding
              contract is only formed when both parties actively agree to terms using the contract
              formation tools provided by the Service
            </li>
            <li>
              You are solely responsible for the accuracy and legality of the content you post
            </li>
            <li>
              Beyond the specific verification checks described in section 12 and any individually
              verified credentials shown on a profile, we do not verify, endorse, or guarantee the
              accuracy of any need, offer, or user profile information
            </li>
            <li>
              You are responsible for assessing the suitability, reliability, and trustworthiness of
              other users before entering into any agreement
            </li>
          </ul>
        </section>

        {/* ── 7. Contracts ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">
            7. Contracts and Binding Agreements
          </h2>
          <p className="mb-3">
            The Service provides general-purpose tools to record exchange contracts linked to needs
            and direct agreements formed without a public listing. They may include party-supplied
            terms, clause starters, deadlines, completion methods, messages and electronic
            signatures.
          </p>
          <p className="mb-3">
            <strong>Direct invitations:</strong> creating or accepting an invitation only grants
            access to the private agreement workspace. It does not constitute acceptance of the
            proposed terms or a signature. Both parties must separately submit and accept the terms,
            then sign, before the agreement is marked active. Invitation links expire, are
            single-use, and may be replaced by the creator before acceptance.
          </p>
          <p className="mb-3">
            <strong>Critical disclaimers:</strong>
          </p>
          <ul className="list-disc pl-5 space-y-1 mb-3">
            <li>
              <strong>We are not a party to any contract</strong> formed between users. Contracts
              are solely between the participating users
            </li>
            <li>We do not guarantee performance, payment, quality, safety, legality or delivery</li>
            <li>
              We do not provide legal advice or act for either party. Templates and clause starters
              are general-purpose aids, not advice tailored to your circumstances. Seek independent
              legal advice for significant, regulated, employment-related or high-value arrangements
            </li>
            <li>
              A record marked as a contract may be legally binding where the required legal elements
              are present, but no label, template, verification badge or electronic signature
              guarantees validity or enforceability
            </li>
            <li>
              Each party is responsible for its legal capacity, authority to contract, accurate
              information, suitable terms, licensing, insurance, tax, consumer-law obligations and
              any required written form or witnessing
            </li>
          </ul>
          <p className="mb-3">
            <strong>Cancellation and disputes:</strong> the Service provides a clear dispute
            process, and every step is recorded on the contract with a timestamp:
          </p>
          <ol className="list-decimal pl-5 space-y-1 mb-3">
            <li>
              The parties talk it out in the contract messages, which form part of the contract
              record
            </li>
            <li>
              Either party may request cancellation, which the other party may accept (the contract
              ends) or decline
            </li>
            <li>
              If a cancellation is declined, the requester may escalate to Antidosis mediation: our
              team reviews the full contract log — terms, signatures, messages and every change, all
              timestamped — and decides
            </li>
            <li>
              The outcome — cancelled, marked complete, or no change — and its reason are recorded
              on the contract, visible to both parties
            </li>
          </ol>
          <p>
            We aim to review escalations within 2 business days; this is a target, not a guarantee.
            We are under no obligation to intervene in disputes between users. Mediation is a
            fair-process review of the contract record — it is not legal advice, arbitration or a
            court, and it does not limit any rights you have under the Australian Consumer Law.
            Verified members may receive enhanced dispute resolution support at our sole discretion.
          </p>
        </section>

        {/* ── 8. Tax, Barter, and Record-Keeping ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">
            8. Tax, Barter, and Record-Keeping
          </h2>
          <p className="mb-3">
            Exchanges arranged through the Service — including swaps and barter where no money
            changes hands — may be <strong>taxable supplies</strong> under Australian tax law, and
            may need to be accounted for at <strong>market value</strong> even when nothing is paid
            in cash.
          </p>
          <ul className="list-disc pl-5 space-y-1 mb-3">
            <li>
              If you are registered (or required to register) for GST, a swap can create GST
              obligations on both sides of the exchange
            </li>
            <li>
              The value of what you supply through the platform counts toward the GST registration
              threshold (currently $75,000 of aggregated turnover)
            </li>
            <li>
              The ATO publishes guidance on barter transactions and the sharing economy (including
              Practical Compliance Guideline PCG 2016/18) that may apply to your exchanges
            </li>
          </ul>
          <p className="mb-3">
            <strong>You are responsible for your own tax affairs.</strong> Keep your own records of
            exchanges you make through the Service. We do not provide tax advice, report individual
            user transactions to you, or withhold amounts on your behalf. If you are unsure how
            these rules apply to you, consult the ATO or a registered tax professional.
          </p>
        </section>

        {/* ── 9. Licensed and Regulated Work ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">9. Licensed and Regulated Work</h2>
          <p className="mb-3">
            In NSW, certain work may only be performed by a licensed tradesperson{" "}
            <strong>regardless of the price</strong>, including:
          </p>
          <ul className="list-disc pl-5 space-y-1 mb-3">
            <li>Electrical wiring and electrical installation work</li>
            <li>Plumbing and drainage work</li>
            <li>Gas-fitting work</li>
            <li>Air-conditioning and refrigeration work</li>
          </ul>
          <p className="mb-3">
            Residential building work valued over <strong>$5,000</strong> (including labour,
            materials, and GST) must be carried out by the holder of an appropriate contractor
            licence.
          </p>
          <p className="mb-3">
            <strong>You must not post or accept work you are not licensed to perform.</strong>{" "}
            Posting or fulfilling regulated work without the required licence is prohibited. For
            regulated categories, only users holding a matching licence credential verified by us
            may express interest in or fulfil a need. We may gate, restrict, or remove any category
            of work at any time where we consider it regulated or unsafe.
          </p>
          <p>
            Our credential verification is an administrative check, not an endorsement or a legal
            clearance. Before engaging anyone for licensed work, you should independently confirm
            their licence (for example, via the NSW Fair Trading licence register).
          </p>
        </section>

        {/* ── 10. Meeting Safely, Insurance, and Working with Children ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">
            10. Meeting Safely, Insurance, and Working with Children
          </h2>
          <p className="mb-3">
            Exchanges on the Service involve meeting other users in person. We are not responsible
            for your safety during any exchange, and we recommend that you:
          </p>
          <ul className="list-disc pl-5 space-y-1 mb-3">
            <li>
              Meet in a public place for a first exchange, and tell someone where you are going and
              when you expect to be done
            </li>
            <li>
              If you engage another user to work in your home, consider asking whether they hold
              public-liability insurance — unlicensed or uninsured work can void insurance coverage
              and leave you exposed
            </li>
            <li>
              For work involving children or people with disability, consider requesting a Working
              with Children Check or police-check credential, and never engage someone for that work
              where a check is legally required unless they hold it
            </li>
          </ul>
          <p className="mb-3">
            We do not insure exchanges and we do not guarantee that any user holds insurance or a
            working-with-children check unless a matching verified credential is shown on their
            profile.
          </p>
          <p>
            <strong>Regulated-work declarations:</strong> for needs and directory specialties that
            involve children or vulnerable people (for example babysitting, tutoring, kids&apos;
            entertainment, aged care or disability support), a matching credential verified by us —
            a Working With Children Check and/or a criminal history check — is required before the
            work can be listed or fulfilled. Posting or offering this work includes an explicit
            declaration that you hold, or will verify before offering the service, the required
            credential. Providing a false declaration is a serious violation: it leads to removal of
            the content and may result in a lifetime ban.
          </p>
        </section>

        {/* ── 11. Reviews and Ratings ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">11. Reviews and Ratings</h2>
          <p className="mb-3">
            The Service includes a review system where users can rate and comment on their
            experience with other users following a completed exchange or acceptance.
          </p>
          <p className="mb-3">
            <strong>By submitting a review, you agree that:</strong>
          </p>
          <ul className="list-disc pl-5 space-y-1 mb-3">
            <li>Your review is based on your genuine, firsthand experience with the other user</li>
            <li>You will not submit false, defamatory, or misleading reviews</li>
            <li>
              You will not manipulate ratings or attempt to artificially inflate or deflate another
              user&apos;s reputation score
            </li>
            <li>
              You will not retaliate against another user with negative feedback for reasons
              unrelated to the exchange
            </li>
          </ul>
          <p>
            We reserve the right to remove reviews that violate these standards or our general
            content policies, without notice and at our sole discretion.
          </p>
        </section>

        {/* ── 12. Verification ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">12. Verification</h2>
          <p className="mb-3">
            The Service is <strong>free</strong> for everyone: there are no fees, subscriptions,
            recurring billing, or payment details collected. A verified Australian mobile number is
            required for participation (posting needs, expressing interest, and messaging). The main
            verified badge additionally requires identity-document review. Eligible users may opt in
            to the public directory; individual licences and qualifications have separate credential
            statuses.
          </p>
          <ul className="list-disc pl-5 space-y-1 mb-3">
            <li>
              <strong>Verification</strong> — granted to users who complete identity verification (a
              government-issued ID reviewed by our team) and mobile-number verification
            </li>
            <li>
              <strong>Revocation</strong> — we may revoke verified status if verification documents
              are found to be false or misleading, or for abuse of the Service
            </li>
            <li>
              <strong>No charge for current core features</strong> — joining, posting, contracting
              and reviewing are free, so no subscription cancellation or refund terms currently
              apply
            </li>
            <li>
              <strong>Future paid features</strong> — if Antidosis introduces paid features in
              future (for example an optional featured-placement subscription for businesses), these
              Terms will be updated and reasonable notice provided before any charge applies. Core
              usage — joining, posting, contracting, and reviewing — remains free
            </li>
          </ul>
        </section>

        {/* ── 13. Intellectual Property ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">13. Intellectual Property</h2>
          <p className="mb-3">
            <strong>Our content:</strong> The Service and its original content (excluding
            user-generated content), features, and functionality are and will remain the exclusive
            property of Martin Khoury trading as antidosis and its licensors. The Service is
            protected by copyright, trademark, and other laws of Australia and foreign countries.
          </p>
          <p className="mb-3">
            <strong>Your content:</strong> You retain ownership of any content you post, upload, or
            submit to the Service (&quot;User Content&quot;). By posting User Content, you grant us
            a non-exclusive, worldwide, royalty-free, sublicensable, and transferable license to
            use, reproduce, distribute, prepare derivative works of, display, and perform your User
            Content in connection with the Service.
          </p>
          <p>
            <strong>Feedback:</strong> If you provide us with feedback, suggestions, or ideas about
            the Service, you grant us a perpetual, irrevocable, royalty-free, worldwide license to
            use and incorporate that feedback into the Service without any obligation to compensate
            you.
          </p>
        </section>

        {/* ── 14. Content Moderation ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">
            14. Content Moderation and Removal
          </h2>
          <p className="mb-3">
            We are not obligated to monitor the Service for inappropriate content. However, we
            reserve the right, in our sole discretion, to:
          </p>
          <ul className="list-disc pl-5 space-y-1 mb-3">
            <li>
              Review, monitor, or remove any User Content at any time, for any reason, without
              notice
            </li>
            <li>Suspend or terminate the account of any user who violates these Terms</li>
            <li>Report illegal activity or content to appropriate law enforcement authorities</li>
            <li>Cooperate with law enforcement and comply with legal process</li>
          </ul>
          <p>We have no liability to you for removing or refusing to post any User Content.</p>
        </section>

        {/* ── 15. Termination ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">15. Termination</h2>
          <p className="mb-3">
            <strong>By you:</strong> You may terminate your account at any time by contacting us at{" "}
            <EmailLink email="support@antidosis.com" className="text-gold hover:underline">
              support@antidosis.com
            </EmailLink>
            . Upon termination, your right to use the Service ceases immediately.
          </p>
          <p className="mb-3">
            <strong>By us:</strong> We may suspend or terminate your account immediately, without
            prior notice or liability, for any reason, including but not limited to:
          </p>
          <ul className="list-disc pl-5 space-y-1 mb-3">
            <li>Violation of these Terms</li>
            <li>Fraudulent, deceptive, or illegal activity</li>
            <li>Creation of risk or legal exposure for us or other users</li>
            <li>Extended periods of inactivity</li>
          </ul>
          <p className="mb-3">
            Severe abuse — scams, threats, illegal activity, or ban evasion — may result in a
            lifetime ban enforced at the account, mobile-number and IP-address level (see section
            5).
          </p>
          <p>
            Upon termination, all provisions of these Terms which by their nature should survive
            termination shall survive, including intellectual property provisions, warranty
            disclaimers, indemnity, and limitations of liability.
          </p>
        </section>

        {/* ── 16. Disclaimers ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">
            16. Disclaimers and Limitation of Liability
          </h2>
          <p className="mb-3">
            <strong>The Service is provided &quot;as is&quot; and &quot;as available&quot;</strong>{" "}
            without warranties of any kind, either express or implied, including, but not limited
            to, implied warranties of merchantability, fitness for a particular purpose, or
            non-infringement.
          </p>
          <p className="mb-3">Specifically, we do not warrant that:</p>
          <ul className="list-disc pl-5 space-y-1 mb-3">
            <li>The Service will be uninterrupted, timely, secure, or error-free</li>
            <li>The results obtained from using the Service will be accurate or reliable</li>
            <li>Any user will fulfil their obligations under any contract or agreement</li>
            <li>Any exchange of goods, services, or value will be safe, legal, or satisfactory</li>
            <li>Defects in the Service will be corrected</li>
          </ul>
          <p className="mb-3">
            <strong>To the maximum extent permitted by law:</strong>
          </p>
          <ul className="list-disc pl-5 space-y-1 mb-3">
            <li>
              We are not liable for any disputes, losses, damages, or injuries arising from user
              interactions, exchanges, or contracts formed through the platform
            </li>
            <li>
              We are not liable for any indirect, incidental, special, consequential, or punitive
              damages, including loss of profits, data, or goodwill
            </li>
            <li>
              Our total liability to you for any claims arising from or relating to the Service is
              limited to the amount you paid us (if any) in the 12 months preceding the claim, or
              AUD $100, whichever is greater
            </li>
          </ul>
          <p>
            Nothing in these Terms excludes, restricts or modifies any consumer guarantee, right or
            remedy you have under the Australian Consumer Law. To the extent permitted by law, our
            liability is limited as set out above.
          </p>
        </section>

        {/* ── 17. Indemnification ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">17. Indemnification</h2>
          <p>
            You agree to indemnify, defend, and hold harmless Martin Khoury trading as antidosis,
            its officers, employees, agents, and affiliates from and against any and all claims,
            liabilities, damages, losses, costs, and expenses (including reasonable legal fees)
            arising out of or in any way connected with: (a) your access to or use of the Service;
            (b) your User Content; (c) your violation of these Terms; (d) your violation of any
            third-party right, including intellectual property or privacy rights; or (e) any dispute
            between you and another user.
          </p>
        </section>

        {/* ── 18. Dispute Resolution ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">18. Dispute Resolution</h2>
          <p className="mb-3">
            <strong>Disputes between users:</strong> disputes about a contract formed through the
            Service follow the in-platform process described in section 7 — contract messages, a
            cancellation request, then escalation to Antidosis mediation for a review of the full
            timestamped contract log.
          </p>
          <p className="mb-3">
            <strong>Informal resolution:</strong> Before filing any formal legal proceeding, you
            agree to contact us at{" "}
            <EmailLink email="support@antidosis.com" className="text-gold hover:underline">
              support@antidosis.com
            </EmailLink>{" "}
            and attempt to resolve the dispute informally for at least 30 days.
          </p>
          <p className="mb-3">
            <strong>Governing law:</strong> These Terms are governed by and construed in accordance
            with the laws of <strong>New South Wales, Australia</strong>, without regard to its
            conflict of law provisions.
          </p>
          <p>
            <strong>Jurisdiction:</strong> Any legal action or proceeding arising out of or relating
            to these Terms shall be brought exclusively in the courts of New South Wales, Australia.
            You consent to the personal jurisdiction of such courts.
          </p>
        </section>

        {/* ── 19. Mesh Store Purchases ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">19. Mesh Store Purchases</h2>
          <p className="mb-3">
            The Service includes a mesh hardware store with two kinds of listings, and the seller is
            different for each:
          </p>
          <ul className="list-disc pl-5 space-y-1 mb-3">
            <li>
              <strong>Listings marked &ldquo;sold by antidosis&rdquo;</strong> are first-party stock
              sold by Martin Khoury trading as antidosis (ABN 96 557 008 393). Orders are placed
              through the Service by signed-in, mobile-verified members and paid directly to us by
              PayID or bank transfer quoting the order reference. Nothing is charged at the time of
              ordering. Australian Consumer Law applies to these sales: if a unit is faulty, not as
              described, or unfit for purpose, you are entitled to a repair, replacement, or refund
              as the law provides. Each unit is configured to the mesh name you supply (firmware,
              Australia Mid radio profile at 915.075 MHz, and your chosen identity) before dispatch;
              if you later re-flash the device or change its radio profile, that is your choice and
              re-configuration may be offered as a paid service rather than assumed as warranty work
            </li>
            <li>
              <strong>All other listings</strong> are sold by independent builders, not by us.
              Price, payment, postage, warranty, and returns are agreed directly between you and the
              builder. We do not process those payments, hold those funds, or take responsibility
              for those goods — section 7 and the marketplace provisions of these Terms apply to
              those transactions
            </li>
          </ul>
          <p>
            We may cancel and fully refund a first-party order where stock is unavailable, payment
            cannot be matched to an order reference, or we reasonably suspect fraud. Delivery
            details and mesh names supplied with an order are handled as described in our{" "}
            <Link href="/privacy" className="text-gold hover:underline">
              Privacy Policy
            </Link>
            .
          </p>
        </section>

        {/* ── 20. Severability ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">20. Severability</h2>
          <p>
            If any provision of these Terms is held to be invalid, illegal, or unenforceable by a
            court of competent jurisdiction, such provision shall be severed from these Terms and
            the remaining provisions shall continue in full force and effect.
          </p>
        </section>

        {/* ── 21. Entire Agreement ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">21. Entire Agreement</h2>
          <p>
            These Terms, together with our{" "}
            <Link href="/privacy" className="text-gold hover:underline">
              Privacy Policy
            </Link>
            , constitute the entire agreement between you and Martin Khoury trading as antidosis
            regarding the Service and supersede all prior agreements, understandings, and
            communications, whether written or oral.
          </p>
        </section>

        {/* ── 22. Contact ── */}
        <section>
          <h2 className="text-lg font-semibold text-gold mb-3">22. Contact Us</h2>
          <p className="mb-3">If you have any questions about these Terms, please contact us:</p>
          <div className="pl-4 border-l-2 border-leather/30">
            <p>
              <strong>Email:</strong>{" "}
              <EmailLink email="support@antidosis.com" className="text-gold hover:underline">
                support@antidosis.com
              </EmailLink>
            </p>
            <p>
              <strong>Entity:</strong> Martin Khoury trading as antidosis
            </p>
            <p>
              <strong>Website:</strong>{" "}
              <Link href="https://www.antidosis.com" className="text-gold hover:underline">
                www.antidosis.com
              </Link>
            </p>
          </div>
        </section>

        <p className="text-[13px] text-ash/50 pt-6 border-t border-leather/10">
          Last updated: 1 December 2026
        </p>
      </article>
    </div>
  );
}
