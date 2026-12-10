import { loadThresholds, summaryTrendStats } from "./common.js";
import runJourney from "./common.js";

export const options = {
  summaryTrendStats,
  thresholds: loadThresholds,
  scenarios: {
    load: {
      executor: "ramping-vus",
      startVUs: 1,
      stages: [
        { target: 5, duration: "1m" },
        { target: 20, duration: "2m" },
        { target: 20, duration: "3m" }
      ],
      gracefulStop: "0s",
      gracefulRampDown: "0s"
    }
  }
};

export default runJourney;
