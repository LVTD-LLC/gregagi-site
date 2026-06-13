export type ReachOutService = 'openclaw' | 'mvp';
export type ReachOutPlacement = 'homepage' | 'servicePage';

type ReachOutMode = 'email' | 'stripe_checkout';

type ServiceConfig = {
  emailSubject: string;
  stripeCheckoutUrl: string;
  labels: Record<ReachOutPlacement, string>;
};

const reachOutMode: ReachOutMode = import.meta.env.PUBLIC_REACH_OUT_MODE === 'stripe_checkout' ? 'stripe_checkout' : 'email';

const reachOutConfig: {
  mode: ReachOutMode;
  email: string;
  services: Record<ReachOutService, ServiceConfig>;
} = {
  mode: reachOutMode,
  email: 'greg@djass.dev',
  services: {
    openclaw: {
      emailSubject: 'OpenClaw Done-For-You Inquiry',
      stripeCheckoutUrl: import.meta.env.PUBLIC_OPENCLAW_DFY_STRIPE_CHECKOUT_URL ?? '',
      labels: {
        homepage: 'Reach out',
        servicePage: 'Request OpenClaw setup',
      },
    },
    mvp: {
      emailSubject: 'MVP Done-For-You Inquiry',
      stripeCheckoutUrl: import.meta.env.PUBLIC_MVP_DFY_STRIPE_CHECKOUT_URL ?? '',
      labels: {
        homepage: 'Reach out',
        servicePage: 'Start MVP consult',
      },
    },
  },
};

function buildMailtoHref(email: string, subject: string): string {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}`;
}

export function getReachOutCta(service: ReachOutService, placement: ReachOutPlacement) {
  const serviceConfig = reachOutConfig.services[service];

  if (reachOutConfig.mode === 'stripe_checkout' && serviceConfig.stripeCheckoutUrl) {
    return {
      href: serviceConfig.stripeCheckoutUrl,
      label: serviceConfig.labels[placement],
    };
  }

  return {
    href: buildMailtoHref(reachOutConfig.email, serviceConfig.emailSubject),
    label: serviceConfig.labels[placement],
  };
}
