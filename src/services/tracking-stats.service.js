import { Tracking } from "../models/tracking.model.js";

// Utility function to group an array of objects by a specific key
const groupBy = (array, key) => {
  return array.reduce((result, item) => {
    const groupKey = item[key];
    if (!result[groupKey]) {
      result[groupKey] = [];
    }
    result[groupKey].push(item);
    return result;
  }, {});
};

export const getRequestsStats = async () => {
  const records = await Tracking.findAll({ raw: true });

  const total_requests = records.reduce((acc, curr) => acc + curr.requestCount, 0);

  // Group by endpointAccess
  const byEndpoint = groupBy(records, "endpointAccess");

  const breakdown = Object.entries(byEndpoint).reduce((acc, [endpoint, reqs]) => {
    // Group inside endpoint by requestMethod
    const byMethod = groupBy(reqs, "requestMethod");
    
    acc[endpoint] = Object.entries(byMethod).reduce((methodAcc, [method, methodReqs]) => {
      methodAcc[method] = methodReqs.reduce((sum, r) => sum + r.requestCount, 0);
      return methodAcc;
    }, {});
    
    return acc;
  }, {});

  return { total_requests, breakdown };
};

export const getResponseTimesStats = async () => {
  const records = await Tracking.findAll({ raw: true });

  const byEndpoint = groupBy(records, "endpointAccess");

  const responseTimes = Object.entries(byEndpoint).reduce((acc, [endpoint, reqs]) => {
    // Map to get all times for this endpoint
    const times = reqs.map((r) => r.responseTime);

    const min = Math.min(...times);
    const max = Math.max(...times);
    const avg = times.reduce((sum, time) => sum + time, 0) / times.length;

    acc[endpoint] = {
      avg: Math.round(avg),
      min,
      max,
    };
    return acc;
  }, {});

  return responseTimes;
};

export const getStatusCodesStats = async () => {
  const records = await Tracking.findAll({ raw: true });

  const statusCodes = records.reduce((acc, curr) => {
    const code = curr.statusCode;
    if (!acc[code]) acc[code] = 0;
    acc[code] += curr.requestCount;
    return acc;
  }, {});

  return statusCodes;
};

export const getPopularEndpointsStats = async () => {
  const records = await Tracking.findAll({ raw: true });

  const byEndpoint = groupBy(records, "endpointAccess");

  // Map each endpoint to its total count
  const endpointCounts = Object.entries(byEndpoint).map(([endpoint, reqs]) => {
    return {
      endpoint,
      count: reqs.reduce((sum, r) => sum + r.requestCount, 0),
    };
  });

  // Find the max
  const mostPopular = endpointCounts.reduce((max, curr) => {
    return curr.count > max.count ? curr : max;
  }, { endpoint: "", count: 0 });

  return {
    most_popular: mostPopular.endpoint,
    request_count: mostPopular.count,
  };
};
