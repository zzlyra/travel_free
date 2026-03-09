// Global map-related variables (Leaflet + OSRM)
let map;
let markers = [];
let sites = []; // { id, name, lat, lng, preferredTime }
let routeLayer = null;

// Simple i18n (zh/en)
const i18n = {
  zh: {
    tripSettingsTitle: "行程需求",
    startLocationLabel: "出发地点",
    startLocationHelp: "可输入城市或精确地点名称。",
    startTimeLabel: "出发时间",
    endTimeLabel: "结束时间",
    dailyStartLabel: "每日开始时间",
    dailyEndLabel: "每日结束时间",
    sitesTitle: "景点列表",
    siteNameLabel: "景点名称",
    preferredTimeLabel: "推荐时间段",
    addSiteHint:
      "在地图上点击可添加景点，或手动输入名称后点“作为当前点添加”。",
    communityInfoTitle: "当地经验",
    communityQueryLabel: "关键词（城市 / 景点）",
    communityHint: "当前从 Reddit 获取部分当地经验，仅供参考。",
    mapTitle: "地图与路线",
    mapHint: "拖动漫布、放大缩小，点击地图添加新景点。",
    itineraryTitle: "日程安排"
  },
  en: {
    tripSettingsTitle: "Trip settings",
    startLocationLabel: "Starting point",
    startLocationHelp: "Enter a city or exact place name.",
    startTimeLabel: "Start time",
    endTimeLabel: "End time",
    dailyStartLabel: "Daily start time",
    dailyEndLabel: "Daily end time",
    sitesTitle: "Sites",
    siteNameLabel: "Site name",
    preferredTimeLabel: "Preferred time slot",
    addSiteHint:
      "Click on the map to add a site, or type a name and add from current center.",
    communityInfoTitle: "Local tips",
    communityQueryLabel: "Keyword (city / attraction)",
    communityHint: "Currently uses Reddit only as a lightweight local-info source.",
    mapTitle: "Map & route",
    mapHint: "Pan, zoom, and click on the map to add new sites.",
    itineraryTitle: "Itinerary"
  }
};

function applyLanguage(lang) {
  const t = i18n[lang] || i18n.zh;
  const ids = [
    "tripSettingsTitle",
    "startLocationLabel",
    "startLocationHelp",
    "startTimeLabel",
    "endTimeLabel",
    "dailyStartLabel",
    "dailyEndLabel",
    "sitesTitle",
    "siteNameLabel",
    "preferredTimeLabel",
    "addSiteHint",
    "communityInfoTitle",
    "communityQueryLabel",
    "communityHint",
    "mapTitle",
    "mapHint",
    "itineraryTitle"
  ];
  ids.forEach((id) => {
    const el = document.getElementById(id);
    if (el && t[id]) {
      el.textContent = t[id];
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  const langSelect = document.getElementById("languageToggle");
  langSelect.addEventListener("change", (e) => {
    applyLanguage(e.target.value);
  });
  applyLanguage("zh");

  initLeafletMap();

  document
    .getElementById("addSiteFromMapBtn")
    .addEventListener("click", addSiteFromMapCenter);
  document.getElementById("planRouteBtn").addEventListener("click", planRoute);
  document.getElementById("clearSitesBtn").addEventListener("click", clearSites);
  document
    .getElementById("fetchRedditBtn")
    .addEventListener("click", fetchRedditPosts);
});

function initLeafletMap() {
  const defaultCenter = [35.681236, 139.767125]; // Tokyo Station
  map = L.map("map").setView(defaultCenter, 12);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/">OpenStreetMap</a> contributors'
  }).addTo(map);

  // Add click listener to map to add sites
  map.on("click", (e) => {
    const { lat, lng } = e.latlng;
    const siteNameInput = document.getElementById("siteNameInput");
    const name =
      siteNameInput.value.trim() ||
      `景点 ${sites.length + 1} (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
    const preferredTime = document.getElementById("sitePreferredTime").value;
    addSite(name, lat, lng, preferredTime, true);
  });
}

function addMarker(lat, lng, label) {
  const marker = L.marker([lat, lng]).addTo(map);
  marker.bindTooltip(label, {
    permanent: true,
    direction: "top",
    className: "site-label"
  });
  markers.push(marker);
  return marker;
}

function clearMarkers() {
  markers.forEach((m) => map.removeLayer(m));
  markers = [];
}

function clearRouteLayer() {
  if (routeLayer) {
    map.removeLayer(routeLayer);
    routeLayer = null;
  }
}

function addSite(name, lat, lng, preferredTime = "any", panTo = false) {
  const id = Date.now().toString() + Math.random().toString(16).slice(2);
  const site = { id, name, lat, lng, preferredTime };
  sites.push(site);

  if (panTo) {
    map.panTo([lat, lng]);
  }
  addMarker(lat, lng, sites.length.toString());
  renderSitesList();
}

function addSiteFromMapCenter() {
  if (!map) return;
  const center = map.getCenter();
  const nameInput = document.getElementById("siteNameInput");
  const name =
    nameInput.value.trim() ||
    `景点 ${sites.length + 1} (${center.lat.toFixed(4)}, ${center.lng.toFixed(
      4
    )})`;
  const preferredTime = document.getElementById("sitePreferredTime").value;
  addSite(name, center.lat, center.lng, preferredTime, false);
}

function removeSite(id) {
  sites = sites.filter((s) => s.id !== id);
  // Rebuild markers to keep labels consistent
  clearMarkers();
  sites.forEach((s, idx) => addMarker(s.lat, s.lng, (idx + 1).toString()));
  renderSitesList();
}

function clearSites() {
  sites = [];
  clearMarkers();
  clearRouteLayer();
  renderSitesList();
  document.getElementById("itineraryContainer").innerHTML = "";
  document.getElementById("summaryBadge").textContent = "";
}

function renderSitesList() {
  const list = document.getElementById("sitesList");
  list.innerHTML = "";
  if (!sites.length) {
    const li = document.createElement("li");
    li.className = "list-group-item small text-muted";
    li.textContent = "尚未添加景点 / No sites yet";
    list.appendChild(li);
    return;
  }

  sites.forEach((site, idx) => {
    const li = document.createElement("li");
    li.className = "list-group-item list-group-item-site";
    li.innerHTML = `
      <div>
        <div><strong>${idx + 1}. ${site.name}</strong></div>
        <div class="text-muted small">
          ${site.lat.toFixed(4)}, ${site.lng.toFixed(4)}
        </div>
      </div>
      <div class="d-flex flex-column align-items-end gap-1">
        <span class="badge bg-info text-dark">${
          site.preferredTime === "any"
            ? "不限"
            : site.preferredTime === "morning"
            ? "上午"
            : site.preferredTime === "afternoon"
            ? "下午"
            : "傍晚/夜景"
        }</span>
        <button class="btn btn-sm btn-outline-danger">×</button>
      </div>
    `;
    li.querySelector("button").addEventListener("click", () => removeSite(site.id));
    list.appendChild(li);
  });
}

async function fetchRedditPosts() {
  const queryInput = document.getElementById("communityQuery");
  const query = queryInput.value.trim() || "travel";
  const container = document.getElementById("redditResults");
  container.innerHTML = "加载中 / Loading...";
  try {
    const res = await fetch(`/api/reddit?query=${encodeURIComponent(query)}`);
    if (!res.ok) {
      container.textContent = "获取失败，请稍后重试。";
      return;
    }
    const data = await res.json();
    if (!data.items || !data.items.length) {
      container.textContent = "暂时没有找到相关讨论。";
      return;
    }
    container.innerHTML = "";
    data.items.forEach((item) => {
      const div = document.createElement("div");
      div.className = "mb-1";
      div.innerHTML = `
        <a href="${item.url}" target="_blank" rel="noopener noreferrer">
          ${item.title}
        </a>
        <div class="text-muted small">
          r/${item.subreddit} · ${item.score} upvotes
        </div>
      `;
      container.appendChild(div);
    });
  } catch (e) {
    console.error(e);
    container.textContent = "获取失败，请检查网络连接。";
  }
}

// Core route planning logic using free OSRM demo server + simple nearest-neighbor optimization
function planRoute() {
  if (!sites.length) {
    alert("请先添加至少一个景点。 / Please add at least one site.");
    return;
  }

  const startDateTime = document.getElementById("startDateTime").value;
  const endDateTime = document.getElementById("endDateTime").value;
  const dailyStart = document.getElementById("dailyStartTime").value || "09:00";
  const dailyEnd = document.getElementById("dailyEndTime").value || "20:00";

  const startMoment = startDateTime ? new Date(startDateTime) : new Date();
  const endMoment = endDateTime ? new Date(endDateTime) : null;

  // Simple nearest-neighbor heuristic to approximate good route order
  const orderedSites = computeNearestNeighborOrder(sites);

  // Call OSRM demo server for routing along that order
  if (orderedSites.length < 2) {
    const itinerary = buildItinerary(
      orderedSites,
      null,
      startMoment,
      endMoment,
      dailyStart,
      dailyEnd
    );
    renderItinerary(itinerary);
    clearMarkers();
    orderedSites.forEach((s, idx) => addMarker(s.lat, s.lng, (idx + 1).toString()));
    return;
  }

  const coords = orderedSites
    .map((s) => `${s.lng.toFixed(6)},${s.lat.toFixed(6)}`)
    .join(";");

  const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`;

  fetch(url)
    .then((res) => res.json())
    .then((data) => {
      if (!data.routes || !data.routes.length) {
        console.error("OSRM routing failed", data);
        alert("路线规划失败，请稍后重试。 / Routing failed, please try again.");
        return;
      }

      const route = data.routes[0];

      // Draw polyline on map
      clearRouteLayer();
      const latLngs = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
      routeLayer = L.polyline(latLngs, {
        color: "#0d6efd",
        weight: 4,
        opacity: 0.85
      }).addTo(map);
      map.fitBounds(routeLayer.getBounds(), { padding: [40, 40] });

      // Build itinerary with legs from OSRM
      const itinerary = buildItinerary(
        orderedSites,
        route,
        startMoment,
        endMoment,
        dailyStart,
        dailyEnd
      );
      renderItinerary(itinerary);

      // Update global sites to ordered route so numbers and list match
      sites = orderedSites;
      renderSitesList();

      // Update markers with new order labels
      clearMarkers();
      orderedSites.forEach((s, idx) => {
        addMarker(s.lat, s.lng, (idx + 1).toString());
      });
    })
    .catch((err) => {
      console.error("OSRM request error", err);
      alert("路线规划失败，请检查网络连接。 / Routing failed, please check your network.");
    });
}

function computeNearestNeighborOrder(inputSites) {
  if (inputSites.length <= 2) return [...inputSites];

  const remaining = inputSites.map((s) => s);
  const ordered = [];

  let current = remaining.shift();
  ordered.push(current);

  while (remaining.length) {
    let bestIdx = 0;
    let bestDist = Infinity;
    remaining.forEach((candidate, idx) => {
      const d = haversineDistance(current, candidate);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = idx;
      }
    });
    current = remaining.splice(bestIdx, 1)[0];
    ordered.push(current);
  }

  return ordered;
}

function haversineDistance(a, b) {
  const toRad = (v) => (v * Math.PI) / 180;
  const R = 6371; // km
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return R * c;
}

function buildItinerary(
  orderedSites,
  route,
  startMoment,
  endMoment,
  dailyStart,
  dailyEnd
) {
  const legs = route ? route.legs : [];
  const dayPlans = [];

  let currentTime = new Date(startMoment.getTime());
  const [dailyStartH, dailyStartM] = dailyStart.split(":").map(Number);
  const [dailyEndH, dailyEndM] = dailyEnd.split(":").map(Number);

  function clampToDailyWindow(date) {
    const start = new Date(date);
    start.setHours(dailyStartH, dailyStartM, 0, 0);
    const end = new Date(date);
    end.setHours(dailyEndH, dailyEndM, 0, 0);
    if (date < start) return start;
    if (date > end) {
      const nextDay = new Date(start);
      nextDay.setDate(nextDay.getDate() + 1);
      return nextDay;
    }
    return date;
  }

  currentTime = clampToDailyWindow(currentTime);

  let currentDay = 1;
  let currentDayItems = [];

  const ESTIMATED_VISIT_MIN = 90; // minutes per site by default

  orderedSites.forEach((site, idx) => {
    if (idx === 0 || !legs.length) {
      // starting point (no leg)
      const visitStart = clampToDailyWindow(currentTime);
      const visitEnd = new Date(
        visitStart.getTime() + ESTIMATED_VISIT_MIN * 60 * 1000
      );
      currentDayItems.push({
        site,
        start: visitStart,
        end: visitEnd,
        legInfo: null
      });
      currentTime = visitEnd;
      return;
    }

    const leg = legs[idx - 1];
    const travelSeconds =
      leg && typeof leg.duration === "number" ? leg.duration : 0;
    const travelMinutes = Math.round(travelSeconds / 60);

    let departTime = clampToDailyWindow(currentTime);
    const arrivalTime = new Date(departTime.getTime() + travelMinutes * 60 * 1000);

    const visitStart = clampToDailyWindow(arrivalTime);

    // Adjust slightly by preferred time slot (simple heuristic)
    if (site.preferredTime && site.preferredTime !== "any") {
      const preferredCenter = getPreferredHour(site.preferredTime);
      const prefTime = new Date(visitStart);
      prefTime.setHours(preferredCenter, 0, 0, 0);
      const diffHours = Math.abs(
        (prefTime.getTime() - visitStart.getTime()) / 3600000
      );
      if (diffHours < 3) {
        // keep change modest
        visitStart.setHours(preferredCenter, visitStart.getMinutes(), 0, 0);
      }
    }

    const visitEnd = new Date(
      visitStart.getTime() + ESTIMATED_VISIT_MIN * 60 * 1000
    );

    // If exceeds daily window, push to next day
    const dayEnd = new Date(visitStart);
    dayEnd.setHours(dailyEndH, dailyEndM, 0, 0);
    if (visitEnd > dayEnd) {
      // close current day
      if (currentDayItems.length) {
        dayPlans.push({
          day: currentDay,
          items: currentDayItems
        });
        currentDay += 1;
      }
      currentDayItems = [];
      const nextDayStart = new Date(visitStart);
      nextDayStart.setDate(nextDayStart.getDate() + 1);
      nextDayStart.setHours(dailyStartH, dailyStartM, 0, 0);
      departTime = nextDayStart;
      const newArrival = new Date(
        departTime.getTime() + travelMinutes * 60 * 1000
      );
      const newVisitStart = clampToDailyWindow(newArrival);
      const newVisitEnd = new Date(
        newVisitStart.getTime() + ESTIMATED_VISIT_MIN * 60 * 1000
      );

      currentDayItems.push({
        site,
        start: newVisitStart,
        end: newVisitEnd,
        legInfo: {
          distanceText:
            typeof leg.distance === "number" ? formatDistance(leg.distance) : "",
          durationText:
            typeof leg.duration === "number" ? formatDuration(leg.duration) : ""
        }
      });
      currentTime = newVisitEnd;
    } else {
      currentDayItems.push({
        site,
        start: visitStart,
        end: visitEnd,
        legInfo: {
          distanceText:
            typeof leg.distance === "number" ? formatDistance(leg.distance) : "",
          durationText:
            typeof leg.duration === "number" ? formatDuration(leg.duration) : ""
        }
      });
      currentTime = visitEnd;
    }
  });

  if (currentDayItems.length) {
    dayPlans.push({
      day: currentDay,
      items: currentDayItems
    });
  }

  // If endMoment is provided, we can add a simple feasibility check
  if (endMoment && currentTime > endMoment) {
    console.warn("Planned itinerary exceeds desired end time.");
  }

  return dayPlans;
}

function getPreferredHour(preferredTime) {
  switch (preferredTime) {
    case "morning":
      return 9;
    case "afternoon":
      return 15;
    case "evening":
      return 19;
    default:
      return 12;
  }
}

function renderItinerary(dayPlans) {
  const container = document.getElementById("itineraryContainer");
  container.innerHTML = "";
  if (!dayPlans || !dayPlans.length) {
    container.textContent = "暂未生成行程。 / No itinerary yet.";
    return;
  }

  let totalSites = 0;
  dayPlans.forEach((dayPlan) => {
    const dayDiv = document.createElement("div");
    dayDiv.className = "itinerary-day";
    const dayTitle = document.createElement("h6");
    dayTitle.textContent = `第 ${dayPlan.day} 天`;
    dayDiv.appendChild(dayTitle);

    dayPlan.items.forEach((item, idx) => {
      totalSites += 1;
      const block = document.createElement("div");
      block.className = "mb-2";

      const startStr = formatTime(item.start);
      const endStr = formatTime(item.end);

      block.innerHTML = `
        <div class="itinerary-item-time">${startStr} - ${endStr}</div>
        <div class="itinerary-item-title">${idx + 1}. ${item.site.name}</div>
        <div class="itinerary-meta">
          ${
            item.legInfo
              ? `路程：${item.legInfo.distanceText} · ${item.legInfo.durationText}`
              : "起点 / Starting point"
          }
        </div>
      `;
      dayDiv.appendChild(block);
    });

    container.appendChild(dayDiv);
  });

  document.getElementById(
    "summaryBadge"
  ).textContent = `共 ${totalSites} 个景点 / ${totalSites} stops`;
}

function formatTime(date) {
  const h = date.getHours().toString().padStart(2, "0");
  const m = date.getMinutes().toString().padStart(2, "0");
  return `${h}:${m}`;
}

function formatDistance(meters) {
  if (!meters && meters !== 0) return "";
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

function formatDuration(seconds) {
  if (!seconds && seconds !== 0) return "";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

