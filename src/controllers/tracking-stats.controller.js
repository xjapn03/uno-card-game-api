import {
  getRequestsStats,
  getResponseTimesStats,
  getStatusCodesStats,
  getPopularEndpointsStats,
} from "../services/tracking-stats.service.js";

export const getRequestsHandler = async (req, res) => {
  const data = await getRequestsStats();
  res.json(data);
};

export const getResponseTimesHandler = async (req, res) => {
  const data = await getResponseTimesStats();
  res.json(data);
};

export const getStatusCodesHandler = async (req, res) => {
  const data = await getStatusCodesStats();
  res.json(data);
};

export const getPopularEndpointsHandler = async (req, res) => {
  const data = await getPopularEndpointsStats();
  res.json(data);
};
