import { summaryTrendStats } from "./common.js";
import runJourney from "./common.js";

export const options = {
  summaryTrendStats,
  scenarios: {
    smoke: {
      executor: "constant-vus",
      vus: 1,
      duration: "1m",
      gracefulStop: "0s"
    }
  }
};

export default runJourney;
