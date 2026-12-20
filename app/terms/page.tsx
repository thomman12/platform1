import Link from 'next/link';
import PolicyLayout from '@/app/components/PolicyLayout';

export const metadata = {
  title: 'Terms of Service | Orbi',
};

const sections = [
  {
    title: '1. About Orbi',
    body: 'Orbi is an independently operated online community platform designed for learning, academic discussions and student collaboration.',
  },
  {
    title: '2. Eligibility',
    body: 'You must be at least 18 years old to register or use Orbi. You must provide accurate registration information and must not impersonate another person.',
  },
  {
    title: '3. Your account',
    body: 'You are responsible for keeping your account credentials secure. You should notify us if you suspect unauthorised access to your account.',
  },
  {
    title: '4. Your content',
    body: 'You retain ownership of the original content you create. By submitting content, you grant Orbi permission to store, display and distribute that content as necessary to operate the platform, subject to your privacy settings.',
  },
  {
    title: '5. Acceptable use',
    body: 'You must not use Orbi for unlawful activities, harassment, discrimination, fraud, spam, copyright infringement or attempts to compromise the platform’s security.',
  },
  {
    title: '6. Communities and audio rooms',
    body: 'All platform rules apply to communities, discussions, live chats and audio rooms. Community administrators may introduce additional rules that are consistent with these terms.',
  },
  {
    title: '7. Content moderation',
    body: 'Reports of prohibited or illegal content will be reviewed and prioritised according to the risk of harm. We may remove content, restrict features or suspend accounts where appropriate. Illegal content will be removed swiftly when identified.',
  },
  {
    title: '8. Reporting and complaints',
    body: 'Users and affected individuals may report content, raise safety concerns or appeal moderation decisions through our support email. We will review the relevant information and communicate the outcome where appropriate.',
  },
  {
    title: '9. Service availability',
    body: 'Orbi is currently a free service. Features may change, and maintenance or technical issues may temporarily affect availability.',
  },
  {
    title: '10. Account deletion',
    body: 'You may request account deletion by contacting our support email. Certain information may need to be retained where necessary for legal, security or legitimate moderation purposes.',
  },
  {
    title: '11. Changes to these terms',
    body: 'These terms may be updated as the platform develops. Significant changes will be communicated appropriately.',
  },
  {
    title: '12. Your legal rights',
    body: 'Nothing in these terms is intended to exclude rights or protections that cannot lawfully be excluded.',
  },
];

export default function TermsPage() {
  return (
    <PolicyLayout title="Terms of Service">
      <p>
        These terms describe the conditions for
        accessing and using Orbi.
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
          Related policies
        </h2>

        <div className="flex flex-col gap-2 text-[#6354E8]">
          <Link href="/privacy">
            Privacy Policy
          </Link>

          <Link href="/community-guidelines">
            Community Guidelines
          </Link>
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold">
          Contact
        </h2>

        <a
          href="mailto:orbiltd.support@gmail.com"
          className="font-medium text-[#6354E8] underline break-all"
        >
          orbiltd.support@gmail.com
        </a>
      </section>
    </PolicyLayout>
  );
}