/**
 * Simple analytics service to track user engagement.
 * In a real-world scenario, this would send data to a service like Google Analytics, Mixpanel, or a custom backend.
 */

export enum AnalyticsEvent {
  SECTION_VIEW = 'section_view',
  BUTTON_CLICK = 'button_click',
}

export interface AnalyticsPayload {
  section?: string;
  item_id?: string;
  button_name?: string;
  timestamp: number;
}

class AnalyticsService {
  private static instance: AnalyticsService;

  private constructor() {}

  public static getInstance(): AnalyticsService {
    if (!AnalyticsService.instance) {
      AnalyticsService.instance = new AnalyticsService();
    }
    return AnalyticsService.instance;
  }

  public track(event: AnalyticsEvent, payload: Omit<AnalyticsPayload, 'timestamp'>) {
    const fullPayload: AnalyticsPayload = {
      ...payload,
      timestamp: Date.now(),
    };

    // Logging to console as a demonstration of the tracking logic.
    // In production, you would replace this with an API call.
    console.log(`[Analytics] ${event.toUpperCase()}:`, fullPayload);

    // Example of how you might send this to a backend:
    // fetch('/api/analytics', {
    //   method: 'POST',
    //   headers: { 'Content-Type': 'application/json' },
    //   body: JSON.stringify({ event, ...fullPayload }),
    // }).catch(err => console.error('Failed to send analytics', err));
  }
}

export const analytics = AnalyticsService.getInstance();
