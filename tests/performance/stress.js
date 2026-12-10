import { summaryTrendStats } from "./common.js";
import runJourney from "./common.js";

export const options = {
  summaryTrendStats,
  scenarios: {
    stress: {
      executor: "ramping-vus",
      startVUs: 1,
      stages: [
        { target: 10, duration: "1m" },
        { target: 20, duration: "2m" },
        { target: 40, duration: "2m" },
        { target: 60, duration: "2m" },
        { target: 60, duration: "2m" }
      ],
      gracefulStop: "0s",
      gracefulRampDown: "0s"
    }
  }
};

export default runJourney;
