export type ReachOutService = 'openclaw' | 'mvp';
export type ReachOutPlacement = 'homepage' | 'servicePage';

type ReachOutMode = 'email' | 'stripe_checkout';

type ServiceConfig = {
  emailSubject: string;
  labels: Record<ReachOutPlacement, string>;
};

const reachOutConfig: {
  mode: ReachOutMode;
  email: string;
  stripeCheckoutUrl: string;
  services: Record<ReachOutService, ServiceConfig>;
} = {
  // Keep this set to `email` for now. Swap to `stripe_checkout` later.
  mode: 'email',
  email: 'greg@djass.dev',
  // Fill when checkout is ready, then set mode to `stripe_checkout`.
  stripeCheckoutUrl: '',
  services: {
    openclaw: {
      emailSubject: 'OpenClaw Done-For-You Inquiry',
      labels: {
        homepage: 'Reach out →',
        servicePage: 'Reach out via email →',
      },
    },
    mvp: {
      emailSubject: 'MVP Done-For-You Inquiry',
      labels: {
        homepage: 'Reach out →',
        servicePage: 'Start via email →',
      },
    },
  },
};

function buildMailtoHref(email: string, subject: string): string {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}`;
}

export function getReachOutCta(service: ReachOutService, placement: ReachOutPlacement) {
  const serviceConfig = reachOutConfig.services[service];

  if (reachOutConfig.mode === 'stripe_checkout' && reachOutConfig.stripeCheckoutUrl) {
    return {
      href: reachOutConfig.stripeCheckoutUrl,
      label: serviceConfig.labels[placement],
    };
  }

  return {
    href: buildMailtoHref(reachOutConfig.email, serviceConfig.emailSubject),
    label: serviceConfig.labels[placement],
  };
}
