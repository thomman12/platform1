import PolicyLayout from '@/app/components/PolicyLayout';

export const metadata = {
  title: 'Community Guidelines | Orbi',
};

const guidelines = [
  {
    title: 'Respect other members',
    body: 'Treat everyone with respect. Harassment, bullying, threats, hate speech, discrimination and targeted abuse are prohibited.',
  },
  {
    title: 'Keep discussions constructive',
    body: 'Orbi is designed for learning, academic discussions and student collaboration. Avoid spam, scams, impersonation and deliberately disruptive behaviour.',
  },
  {
    title: 'Keep the platform safe',
    body: 'Do not share illegal material, sexually explicit content, exploitative content, violent threats or content encouraging suicide or self-harm.',
  },
  {
    title: 'Protect personal information',
    body: 'Do not publish another person’s private information without permission. Never request passwords, financial details or sensitive identification documents.',
  },
  {
    title: 'Use audio rooms responsibly',
    body: 'The same community rules apply to live audio. Do not harass participants, broadcast prohibited material or record others without their permission.',
  },
  {
    title: 'Age requirement',
    body: 'Orbi is intended for users aged 18 and over. Do not misrepresent your age or help underage users bypass restrictions.',
  },
  {
    title: 'Moderation and enforcement',
    body: 'Violations may result in content removal, community restrictions, account suspension or permanent removal from the platform.',
  },
];

export default function CommunityGuidelinesPage() {
  return (
    <PolicyLayout title="Community Guidelines">
      <p>
        Orbi is a space for learning, collaboration
        and meaningful student discussions.
        Everyone has a responsibility to help
        maintain a safe and respectful environment.
      </p>

      {guidelines.map((item) => (
        <section key={item.title}>
          <h2 className="mb-2 text-xl font-semibold text-[#20243A]">
            {item.title}
          </h2>
          <p>{item.body}</p>
        </section>
      ))}

      <section>
        <h2 className="mb-2 text-xl font-semibold text-[#20243A]">
          Reporting and appeals
        </h2>

        <p>
          If you encounter illegal content, abuse,
          or a violation of these guidelines,
          please contact us. Include the relevant
          username, community, link and a description
          of the issue where possible.
          Do not download or forward illegal material.
        </p>

        <p className="mt-3">
          You can also contact us to appeal a
          moderation decision or raise a complaint.
        </p>

        <a
          href="mailto:orbiltd.support@gmail.com"
          className="mt-3 inline-block font-medium text-[#6354E8] underline break-all"
        >
          orbiltd.support@gmail.com
        </a>
      </section>
    </PolicyLayout>
  );
}