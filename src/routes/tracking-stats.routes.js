import { Router } from "express";
import {
  getRequestsHandler,
  getResponseTimesHandler,
  getStatusCodesHandler,
  getPopularEndpointsHandler,
} from "../controllers/tracking-stats.controller.js";

export const trackingStatsRouter = Router();

trackingStatsRouter.get("/requests", getRequestsHandler);
trackingStatsRouter.get("/response-times", getResponseTimesHandler);
trackingStatsRouter.get("/status-codes", getStatusCodesHandler);
trackingStatsRouter.get("/popular-endpoints", getPopularEndpointsHandler);
