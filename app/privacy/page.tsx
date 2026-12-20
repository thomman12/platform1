import PolicyLayout from '@/app/components/PolicyLayout';

export const metadata = {
  title: 'Privacy Policy | Orbi',
};

const sections = [
  {
    title: '1. Who we are',
    body: 'Orbi is an independently operated online student community platform based in the United Kingdom. Privacy enquiries can be directed to our support email.',
  },
  {
    title: '2. Information we collect',
    body: 'We collect account information including your email address, username, profile details and selected avatar. We also process your posts, chat messages, community memberships, interactions and moderation records. Technical information may include IP addresses, browser information and authentication activity.',
  },
  {
    title: '3. How we use your information',
    body: 'We use personal information to provide and maintain accounts, verify email addresses, deliver platform features, manage communities, respond to support requests, prevent abuse and maintain platform security.',
  },
  {
    title: '4. Lawful bases for processing',
    body: 'We process information where necessary to provide the requested service, pursue legitimate interests in platform security and moderation, comply with legal obligations, or where applicable, with your consent.',
  },
  {
    title: '5. Authentication',
    body: 'Account authentication is provided through Supabase Auth. Passwords are submitted to the authentication service for account creation and verification. Authentication cookies and browser storage are used to support login sessions and registration.',
  },
  {
    title: '6. Community content',
    body: 'Your username, avatar and other profile information may be visible to other users. Posts, messages and community activity may be visible according to the relevant community settings and access permissions.',
  },
  {
    title: '7. Live audio rooms',
    body: 'Live audio rooms require access to your microphone when you choose to speak. Audio is transmitted between participants using real-time communication technology. Room participation and connection information may also be processed.',
  },
  {
    title: '8. Third-party service providers',
    body: 'Orbi uses Supabase for authentication, database services, storage and real-time functionality; Resend for transactional emails; and Vercel for website hosting. These services process information as necessary to provide their respective functions.',
  },
  {
    title: '9. International data transfers',
    body: 'Our service providers may process information outside the United Kingdom. The applicable transfer arrangements and safeguards will be documented before public launch.',
  },
  {
    title: '10. Cookies and tracking',
    body: 'Orbi uses cookies and browser storage to provide essential functionality, maintain authentication sessions and support registration. Advertising and optional analytics tracking are not currently planned.',
  },
  {
    title: '11. Data retention',
    body: 'We intend to retain personal information only for as long as necessary to provide the service, maintain security, handle legitimate complaints and comply with applicable legal obligations.',
  },
  {
    title: '12. Data security',
    body: 'Orbi uses authentication, database access controls and other technical measures designed to protect user information. However, no online service can guarantee absolute security.',
  },
  {
    title: '13. Your privacy rights',
    body: 'Depending on the circumstances, you may have rights to access, correct, erase, restrict or obtain a copy of your personal information, object to its processing, and withdraw consent where consent is the applicable lawful basis.',
  },
  {
    title: '14. Account deletion',
    body: 'You may request deletion of your account and personal information by contacting our support email. We may need to verify your identity before processing the request. Certain information may be retained where legally permitted or required.',
  },
  {
    title: '15. Age restriction',
    body: 'Orbi is intended for individuals aged 18 and over. If you believe an underage individual has registered, please contact us so that we can investigate and take appropriate action.',
  },
  {
    title: '16. Changes to this policy',
    body: 'This privacy policy may be updated when platform features, data processing practices or legal requirements change.',
  },
];

export default function PrivacyPage() {
  return (
    <PolicyLayout title="Privacy Policy">

      <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        Draft policy — pending final review before
        public registration opens.
      </div>

      <p>
        This policy explains how Orbi collects,
        uses and protects personal information.
      </p>

      {sections.map((section) => (
        <section key={section.title}>
          <h2 className="mb-2 text-xl font-semibold text-[#20243A]">
            {section.title}
          </h2>
          <p>{section.body}</p>
        </section>
      ))}

      <section>
        <h2 className="mb-2 text-xl font-semibold">
          Contact us
        </h2>

        <p>
          For privacy enquiries, account deletion
          requests or concerns about your personal
          information, please contact:
        </p>

        <a
          href="mailto:orbiltd.support@gmail.com"
          className="font-medium text-[#6354E8] underline break-all"
        >
          orbiltd.support@gmail.com
        </a>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold">
          Complaints
        </h2>

        <p>
          You also have the right to raise a data
          protection complaint with the Information
          Commissioner&apos;s Office (ICO).
        </p>

        <a
          href="https://ico.org.uk/make-a-complaint/"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-[#6354E8] underline"
        >
          Information Commissioner's Office
        </a>
      </section>

    </PolicyLayout>
  );
}