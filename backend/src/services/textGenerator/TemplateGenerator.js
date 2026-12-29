import { TextGenerator } from './TextGenerator.js';
import { GOOGLE_HEADLINE_MAX, GOOGLE_DESCRIPTION_MAX } from '../../config/constants.js';

function truncate(str, max) {
  const clean = String(str || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, max).trimEnd();
}

function formatEventDate(eventDate) {
  const date = new Date(eventDate);
  if (Number.isNaN(date.getTime())) return 'Upcoming Date';
  return date.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
}

/**
 * Offline, deterministic TemplateGenerator requiring zero API keys.
 * Generates compliant, audience-tailored copy for every channel and landing asset.
 */
export class TemplateGenerator extends TextGenerator {
  constructor() {
    super('template');
  }

  async generateAsset({ assetType, brief, variationSeed = 0 }) {
    const program = brief.program;
    const eventType = brief.eventType;
    const dateStr = formatEventDate(brief.eventDate);
    const timeStr = `${brief.eventTime} ${brief.timeZone}`;
    const audience = brief.targetAudience;
    const slug = slugify(`${program}-${eventType}`);
    const baseUrl = `https://connected.edu/events/${slug}`;
    const alt = variationSeed % 2 === 1;

    switch (assetType) {
      case 'meta_ad':
        return {
          title: `Meta Ads — ${program} ${eventType}`,
          provider: this.providerName,
          content: {
            primaryText: alt
              ? `Ready to explore the ${program} at Connected University? Join our live ${eventType.toLowerCase()} on ${dateStr} (${timeStr}) designed for ${audience}. Meet faculty, ask admissions questions, and review curriculum details.`
              : `Thinking about advancing with our ${program}? Reserve your seat for Connected University's ${eventType} on ${dateStr} at ${timeStr}. Built for ${audience}, this interactive session covers coursework, flexible schedules, and application tips.`,
            headline: alt
              ? `Explore Our ${program} Live`
              : `${program} ${eventType} — Register`,
            description: `Live ${eventType} on ${dateStr}. Connect with Connected University faculty & admissions.`,
            cta: 'Register Now',
          },
        };

      case 'linkedin_ad':
        return {
          title: `LinkedIn Ads — ${program} ${eventType}`,
          provider: this.providerName,
          content: {
            introductoryText: alt
              ? `Advance your academic goals with Connected University's ${program}. On ${dateStr} at ${timeStr}, join program directors and admissions advisors for a focused ${eventType} tailored to ${audience}. Learn how the curriculum fits working schedules and review admissions milestones.`
              : `Professionals and prospective learners: join Connected University on ${dateStr} (${timeStr}) for an inside look at our ${program}. This ${eventType} is designed for ${audience} seeking clear information on coursework, faculty mentorship, and application requirements.`,
            headline: `${program}: Live ${eventType}`,
            description: `Discover curriculum highlights and admissions guidance on ${dateStr}. Save your spot today.`,
            cta: 'Sign Up',
          },
        };

      case 'google_search_ad': {
        const shortProgram =
          program === 'MS Computer Science'
            ? 'MS CS'
            : program === 'Online MBA'
            ? 'Online MBA'
            : program;
        const rawHeadline = alt
          ? `${shortProgram} Info Event`
          : `${shortProgram} ${eventType}`;
        const headline = truncate(
          rawHeadline.length <= GOOGLE_HEADLINE_MAX
            ? rawHeadline
            : `${shortProgram} Live Event`,
          GOOGLE_HEADLINE_MAX
        );
        const rawDesc = alt
          ? `Join Connected Univ ${shortProgram} session on ${dateStr}. Explore curriculum & apply.`
          : `Attend our ${shortProgram} ${eventType} on ${dateStr}. Meet faculty and admissions team.`;
        const description = truncate(rawDesc, GOOGLE_DESCRIPTION_MAX);

        return {
          title: `Google Search Ads — ${program}`,
          provider: this.providerName,
          content: {
            headline,
            description,
            displayUrl: `connected.edu/${slugify(shortProgram)}`,
            finalUrl: baseUrl,
          },
        };
      }

      case 'retargeting':
        return {
          title: `Retargeting Ad — ${program} Reminder`,
          provider: this.providerName,
          content: {
            primaryText: alt
              ? `Still considering the ${program}? Spots are open for our upcoming ${eventType} on ${dateStr} (${timeStr}). Get your questions answered directly by Connected University advisors.`
              : `You checked out Connected University's ${program} — now see it live! Join our ${eventType} on ${dateStr} at ${timeStr} for a concise walkthrough tailored to ${audience}.`,
            headline: truncate(`Save Your Seat: ${program}`, 45),
            description: `Quick live session on ${dateStr}. Review deadlines and program structure.`,
            cta: 'Reserve My Spot',
          },
        };

      case 'organic_social':
        return {
          title: `Organic Social — ${program} Post`,
          provider: this.providerName,
          content: {
            caption: alt
              ? `Curious about what makes Connected University's ${program} stand out? Join our upcoming ${eventType} on ${dateStr} at ${timeStr} to hear from faculty, current students, and admissions. Ideal for ${audience}. Link in bio to register!`
              : `Mark your calendar! Our ${program} ${eventType} is happening on ${dateStr} (${timeStr}). Whether you're exploring courses, timelines, or next steps, this session is built for ${audience}. Reserve your free seat today!`,
            hashtags: `#ConnectedUniversity #${program.replace(/\s+/g, '')} #HigherEd #${eventType.replace(/\s+/g, '')} #Admissions`,
            cta: 'Register via Link in Bio',
          },
        };

      case 'email_campaign':
        return {
          title: `Email Campaign — ${program} Invitation`,
          provider: this.providerName,
          content: {
            subject: alt
              ? `You're invited: ${program} ${eventType} on ${dateStr}`
              : `Join us live: Explore Connected University's ${program}`,
            previewText: `Meet faculty, review curriculum details, and get admissions guidance on ${dateStr}.`,
            body: `Hello,\n\nWe invite you to attend Connected University's upcoming ${program} ${eventType} on ${dateStr} at ${timeStr}.\n\nThis session is thoughtfully designed for ${audience} who want a clear, practical overview of:\n• Core curriculum, concentrations, and learning format\n• Application requirements, key deadlines, and available financial aid options\n• Live Q&A with faculty and admissions advisors\n\nPlease note that attendance is free, and our admissions team will share helpful preparation resources afterward.\n\nWe look forward to welcoming you!\n\nWarm regards,\nAdmissions & Enrollment Marketing\nConnected University`,
            cta: 'Save Your Seat Now',
          },
        };

      case 'landing_page':
        return {
          title: `Landing Page — ${program} ${eventType}`,
          provider: this.providerName,
          content: {
            heroHeading: `Discover Your Next Chapter with Connected University's ${program}`,
            subheading: `Join our interactive ${eventType} on ${dateStr} at ${timeStr} — designed specifically for ${audience}.`,
            programDetails: `The ${program} at Connected University combines rigorous academic foundations with applied, real-world projects taught by experienced faculty. Learn about course pacing, specializations, and student support services built for modern learners.`,
            eventInformation: `${eventType} | Date: ${dateStr} | Time: ${timeStr} | Host: Connected University Admissions Office`,
            benefits: [
              'Live walkthrough of curriculum, electives, and experiential learning',
              'Direct Q&A with program faculty and dedicated admissions advisors',
              'Clear guidance on application checklists, timelines, and financial aid',
              'Connect with peers sharing similar academic and professional interests',
            ],
            cta: 'Complete Your Registration',
            registrationSectionHeading: `Reserve Your Seat for the ${program} ${eventType}`,
          },
        };

      case 'registration_form':
        return {
          title: `Registration Form — ${program}`,
          provider: this.providerName,
          content: {
            formTitle: `${program} ${eventType} Registration`,
            submitLabel: 'Register for Event',
            hasEmailConsent: true,
            emailConsentText:
              'I agree to receive event reminders, program updates, and admissions communications from Connected University via email. I may unsubscribe at any time.',
            fields: [
              { name: 'fullName', label: 'Full Name', type: 'text', required: true },
              { name: 'email', label: 'Email Address', type: 'email', required: true },
              { name: 'phone', label: 'Phone Number', type: 'tel', required: false },
              {
                name: 'program',
                label: 'Program of Interest',
                type: 'select',
                required: true,
                defaultValue: program,
                options: [
                  'Online MBA',
                  'MS Computer Science',
                  'BBA',
                  'Data Science',
                  'Engineering',
                ],
              },
              {
                name: 'emailConsent',
                label: 'Email Marketing Consent',
                type: 'checkbox',
                required: true,
              },
            ],
          },
        };

      default:
        throw new Error(`Unsupported asset type: ${assetType}`);
    }
  }
}
