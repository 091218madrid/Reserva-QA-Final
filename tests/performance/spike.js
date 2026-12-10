import { summaryTrendStats } from "./common.js";
import runJourney from "./common.js";

export const options = {
  summaryTrendStats,
  scenarios: {
    spike: {
      executor: "ramping-vus",
      startVUs: 1,
      stages: [
        { target: 1, duration: "55s" },
        { target: 40, duration: "5s" },
        { target: 40, duration: "2m" },
        { target: 1, duration: "5s" },
        { target: 1, duration: "55s" }
      ],
      gracefulStop: "0s",
      gracefulRampDown: "0s"
    }
  }
};

export default runJourney;
