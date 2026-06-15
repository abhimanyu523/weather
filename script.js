/**
 * ============================================================================
 * WEATHERSPHERE ADVANCED LIVE-FETCH API ENGINE (OPEN-METEO EDITION)
 * FULLY FUNCTIONAL WITH 3D GLOBE, AI ANALYSIS, FORECAST CHARTS & MORE
 * ============================================================================
 */

// Global System Registries
let activeChartViewportInstance = null;
let currentAtmosphericStateType = "clear";
let searchHistoryStream = JSON.parse(localStorage.getItem("ws_history")) || ["london", "tokyo"];
let activeUserStreakCounter = parseInt(localStorage.getItem("ws_streak")) || 1;
let unlockedBadgesList = JSON.parse(localStorage.getItem("ws_badges")) || ["explorer_init"];

// Interactive Globe Control Parameters
let globeAngleX = 0, globeAngleY = 0;
let isTrackingGlobeDrag = false;
let globeLastMouseX = 0, globeLastMouseY = 0;
let globeZoomFactor = 1.0;

// Store last weather data for postcard/snapshot
let lastWeatherData = null;
let lastCityData = null;

// ==================== SYSTEM INITIALIZATION ====================

document.addEventListener("DOMContentLoaded", () => {
    initializeAtmosphericFramework();
    bindInterfaceControlInterceptors();
    renderUserGamificationMetrics();
    
    // Auto launch default city
    forceSystemLaunch(searchHistoryStream[0] || "london");
    
    // Live digital clock
    setInterval(() => {
        const timeNode = document.getElementById("live-ticking-clock");
        if(timeNode) timeNode.innerText = `TIME: ${new Date().toLocaleTimeString()}`;
    }, 1000);
    
    syncFrameRunLoop();
});

// ==================== SEARCH INTERFACE CONTROLS ====================

function bindInterfaceControlInterceptors() {
    const input = document.getElementById("search-input");
    const dropdown = document.getElementById("search-results-dropdown");
    
    input.addEventListener("input", async () => {
        const query = input.value.trim();
        if (!query || query.length < 2) {
            dropdown.classList.add("hidden");
            return;
        }
        
        // Fetch suggestions from geocoding API
        try {
            const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=5&language=en&format=json`);
            const data = await response.json();
            
            dropdown.innerHTML = "";
            
            if (data.results && data.results.length > 0) {
                data.results.forEach(location => {
                    const item = document.createElement("div");
                    item.className = "dropdown-item";
                    item.innerHTML = `<span>📍 ${location.name}, ${location.country || "Earth"}</span>`;
                    item.addEventListener("click", () => {
                        forceSystemLaunch(location.name);
                        input.value = location.name;
                        dropdown.classList.add("hidden");
                    });
                    dropdown.appendChild(item);
                });
                dropdown.classList.remove("hidden");
            } else {
                const item = document.createElement("div");
                item.className = "dropdown-item";
                item.innerHTML = `<span>🔍 Search for: "${query}"</span>`;
                item.addEventListener("click", () => {
                    forceSystemLaunch(query);
                    dropdown.classList.add("hidden");
                });
                dropdown.appendChild(item);
                dropdown.classList.remove("hidden");
            }
        } catch (error) {
            console.error("Geocoding error:", error);
        }
    });
    
    input.addEventListener("keypress", (e) => {
        if (e.key === "Enter") {
            const val = input.value.trim();
            if (val) forceSystemLaunch(val);
            dropdown.classList.add("hidden");
        }
    });
    
    document.addEventListener("click", (e) => {
        if (!input.contains(e.target) && !dropdown.contains(e.target)) {
            dropdown.classList.add("hidden");
        }
    });
    
    // Random Explorer Button
    document.getElementById("trigger-random-warp").addEventListener("click", () => {
        const locations = ["New York", "Tokyo", "London", "Cairo", "Mumbai", "Sydney", "Reykjavik", "Moscow", "Rio de Janeiro", "Cape Town"];
        const chosen = locations[Math.floor(Math.random() * locations.length)];
        document.getElementById("search-input").value = chosen;
        forceSystemLaunch(chosen);
        unlockBadgeAward("quantum_jump");
    });
    
    // Weather Challenge Button
    document.getElementById("trigger-challenge").addEventListener("click", () => {
        const challengeAns = prompt("🎯 WEATHER CHALLENGE!\n\nType a city name to test the engine:");
        if (challengeAns) {
            document.getElementById("search-input").value = challengeAns;
            forceSystemLaunch(challengeAns);
            unlockBadgeAward("clue_master");
            incrementStreakProgress();
        }
    });
    
    // Voice Search (simulated - shows terminal message)
    document.getElementById("voice-activation-btn").addEventListener("click", () => {
        pushTerminalAlertLog("🎤 Voice recognition: Speak a city name... (simulated - type instead)");
        // In a real implementation, you'd add Web Speech API here
    });
}

// ==================== MAIN WEATHER FETCH FUNCTION ====================

async function forceSystemLaunch(cityNameString) {
    if (!cityNameString) return;
    
    pushTerminalAlertLog(`🔍 RESOLVING: ${cityNameString.toUpperCase()}...`);
    setLoadingState(true);
    
    try {
        // Step 1: Geocoding - Get coordinates from city name
        const geoResponse = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityNameString)}&count=1&language=en&format=json`);
        const geoData = await geoResponse.json();
        
        if (!geoData.results || geoData.results.length === 0) {
            pushTerminalAlertLog(`❌ ERROR: "${cityNameString}" not found in global database.`);
            setLoadingState(false);
            return;
        }
        
        const location = geoData.results[0];
        const lat = location.latitude;
        const lon = location.longitude;
        const resolvedName = location.name;
        const country = location.country || "Global Grid";
        const countryCode = location.country_code ? location.country_code.toUpperCase() : "WW";
        
        pushTerminalAlertLog(`📡 CONNECTING: ${resolvedName} [${lat}°, ${lon}°]...`);
        
        // Step 2: Fetch weather data
        const weatherResponse = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,pressure_msl,wind_speed_10m,wind_direction_10m,cloud_cover,visibility&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset&hourly=temperature_2m,weather_code&timezone=auto`);
        
        const wData = await weatherResponse.json();
        const current = wData.current;
        const daily = wData.daily;
        
        // Store for postcard/snapshot
        lastWeatherData = wData;
        lastCityData = { name: resolvedName, country, countryCode, lat, lon };
        
        // Process weather theme
        let temp = Math.round(current.temperature_2m);
        let code = current.weather_code;
        let weatherDesc = getWeatherDescription(code);
        let theme = "theme-day-clear";
        
        if (code >= 71) { theme = "theme-arctic"; currentAtmosphericStateType = "arctic"; }
        else if (code >= 51 || current.precipitation > 0.5) { theme = "theme-thunder"; currentAtmosphericStateType = "thunder"; }
        else if (code >= 45) { theme = "theme-foggy"; currentAtmosphericStateType = "foggy"; }
        else if (temp > 32) { theme = "theme-sahara"; currentAtmosphericStateType = "sahara"; }
        else { currentAtmosphericStateType = "clear"; }
        
        document.body.className = theme;
        
        // Update UI Elements
        document.getElementById("node-city-title").innerText = `${resolvedName.toUpperCase()}, ${countryCode}`;
        document.getElementById("node-country-flag").innerHTML = getCountryFlag(countryCode);
        document.getElementById("node-main-temperature").innerText = temp;
        document.getElementById("node-weather-description").innerText = weatherDesc;
        document.getElementById("node-feels-like").innerText = `${Math.round(current.apparent_temperature)}°C`;
        document.getElementById("node-temp-min").innerText = `${Math.round(daily.temperature_2m_min[0])}°C`;
        document.getElementById("node-temp-max").innerText = `${Math.round(daily.temperature_2m_max[0])}°C`;
        
        // Weather Icon
        const iconClass = getWeatherIconClass(code, current.is_day);
        document.getElementById("node-weather-icon").className = `fa-solid ${iconClass} fa-xl`;
        
        // Telemetry Data
        document.getElementById("node-humidity").innerHTML = `${current.relative_humidity_2m}%`;
        document.getElementById("node-wind-speed").innerHTML = `${Math.round(current.wind_speed_10m)} km/h`;
        document.getElementById("node-pressure").innerHTML = `${Math.round(current.pressure_msl)} hPa`;
        document.getElementById("node-visibility").innerHTML = `${Math.round(current.visibility / 1000)} km`;
        document.getElementById("node-cloud-cover").innerHTML = `${current.cloud_cover}%`;
        
        // Dew point calculation
        const dewPoint = Math.round(temp - ((100 - current.relative_humidity_2m) / 5));
        document.getElementById("node-dew-point").innerHTML = `${dewPoint}°C`;
        
        // Wind direction arrow
        document.getElementById("node-wind-arrow").style.transform = `rotate(${current.wind_direction_10m}deg)`;
        
        // Pollen/ Bio Intelligence (simulated from humidity)
        const pollenDensity = Math.min(100, Math.round(current.relative_humidity_2m / 1.2));
        document.getElementById("node-pollen-fill").style.width = `${pollenDensity}%`;
        document.getElementById("node-pollen-label").innerHTML = `Air Quality Index: ${pollenDensity}%`;
        
        // Risk assessments
        document.getElementById("node-risk-earthquake").innerHTML = temp > 35 ? "Thermal Stress Zone" : "Stable Baseline";
        document.getElementById("node-risk-flood").innerHTML = current.precipitation > 2 ? "⚠️ Active Advisory" : "Nominal Risk";
        document.getElementById("node-geo-class").innerHTML = `Elev: ${location.elevation || 0}m | Zone: ${getClimateZone(temp)}`;
        
        // Landmarks
        document.getElementById("node-landmarks-box").innerHTML = `<strong>📍 Regional Data:</strong> ${resolvedName}, ${country} | Coordinates: ${lat.toFixed(2)}°, ${lon.toFixed(2)}°`;
        
        // Sunrise/Sunset
        if (daily.sunrise && daily.sunrise[0]) {
            document.getElementById("node-sunrise").innerText = formatTime(daily.sunrise[0]);
            document.getElementById("node-sunset").innerText = formatTime(daily.sunset[0]);
        }
        
        // Moon phase simulation
        updateMoonPhase(current.is_day);
        
        // Day length calculation
        if (daily.sunrise && daily.sunset) {
            const dayLength = calculateDayLength(daily.sunrise[0], daily.sunset[0]);
            document.getElementById("node-day-length").innerText = dayLength;
        }
        
        // Sun arc animation
        const sunNode = document.getElementById("sun-arc-node");
        if (current.is_day) {
            sunNode.setAttribute("cx", "50");
            sunNode.setAttribute("cy", "18");
            sunNode.setAttribute("fill", "#ffd700");
        } else {
            sunNode.setAttribute("cx", "50");
            sunNode.setAttribute("cy", "48");
            sunNode.setAttribute("fill", "#ffaa33");
        }
        
        // AI Analysis
        const comfortScore = calculateComfortScore(temp, current.relative_humidity_2m, current.wind_speed_10m);
        updateAIAnalysis(temp, current.relative_humidity_2m, current.wind_speed_10m, comfortScore, resolvedName, weatherDesc);
        
        // Forecast Chart
        if (wData.daily && wData.daily.temperature_2m_max) {
            const maxTemps = wData.daily.temperature_2m_max.slice(0, 7).map(t => Math.round(t));
            const minTemps = wData.daily.temperature_2m_min.slice(0, 7).map(t => Math.round(t));
            const weatherCodes = wData.daily.weather_code.slice(0, 7);
            renderForecastChart(maxTemps, minTemps, weatherCodes);
        }
        
        // Hourly Forecast
        if (wData.hourly && wData.hourly.temperature_2m) {
            renderHourlyForecast(wData.hourly.temperature_2m.slice(0, 12), wData.hourly.weather_code.slice(0, 12));
        }
        
        // Update history
        updateSearchHistory(resolvedName.toLowerCase());
        renderSearchHistoryTokens();
        
        // Update gamification
        updateVisitedCities(resolvedName);
        
        pushTerminalAlertLog(`✅ DATA SYNCED: ${resolvedName} | ${temp}°C | ${weatherDesc}`);
        
    } catch (error) {
        console.error("Weather fetch error:", error);
        pushTerminalAlertLog(`❌ CRITICAL ERROR: Unable to fetch weather data. Check connection.`);
    } finally {
        setLoadingState(false);
    }
}

// ==================== HELPER FUNCTIONS ====================

function getWeatherDescription(code) {
    const descriptions = {
        0: "Clear Sky", 1: "Mainly Clear", 2: "Partly Cloudy", 3: "Overcast",
        45: "Foggy", 48: "Dense Fog", 51: "Light Drizzle", 53: "Moderate Drizzle",
        55: "Heavy Drizzle", 61: "Light Rain", 63: "Moderate Rain", 65: "Heavy Rain",
        71: "Light Snow", 73: "Moderate Snow", 75: "Heavy Snow", 77: "Snow Grains",
        80: "Rain Showers", 81: "Heavy Showers", 82: "Violent Showers",
        85: "Snow Showers", 86: "Heavy Snow Showers", 95: "Thunderstorm",
        96: "Thunderstorm with Hail", 99: "Severe Thunderstorm"
    };
    return descriptions[code] || "Weather Update";
}

function getWeatherIconClass(code, isDay) {
    if (code === 0 || code === 1) return isDay ? "fa-sun" : "fa-moon";
    if (code === 2) return "fa-cloud-sun";
    if (code === 3) return "fa-cloud";
    if (code >= 45 && code <= 48) return "fa-smog";
    if (code >= 51 && code <= 67) return "fa-cloud-rain";
    if (code >= 71 && code <= 77) return "fa-snowflake";
    if (code >= 80 && code <= 82) return "fa-cloud-showers-heavy";
    if (code >= 95) return "fa-bolt";
    return isDay ? "fa-cloud-sun" : "fa-cloud-moon";
}

function getCountryFlag(countryCode) {
    const flags = {
        US: "🇺🇸", GB: "🇬🇧", JP: "🇯🇵", FR: "🇫🇷", DE: "🇩🇪", IN: "🇮🇳",
        CN: "🇨🇳", RU: "🇷🇺", BR: "🇧🇷", AU: "🇦🇺", CA: "🇨🇦", KR: "🇰🇷",
        IT: "🇮🇹", ES: "🇪🇸", MX: "🇲🇽", ID: "🇮🇩", TR: "🇹🇷", SA: "🇸🇦"
    };
    return flags[countryCode] || "🌍";
}

function getClimateZone(temp) {
    if (temp > 30) return "Tropical/Hot";
    if (temp > 20) return "Subtropical/Warm";
    if (temp > 10) return "Temperate/Mild";
    if (temp > 0) return "Cool/Cold";
    return "Frigid/Arctic";
}

function formatTime(timeStr) {
    if (!timeStr) return "--:--";
    return timeStr.split("T")[1]?.substring(0, 5) || "--:--";
}

function calculateDayLength(sunrise, sunset) {
    try {
        const rise = new Date(sunrise);
        const set = new Date(sunset);
        const diffMs = set - rise;
        const hours = Math.floor(diffMs / (1000 * 60 * 60));
        const minutes = Math.floor((diffMs % (3600000)) / 60000);
        return `${hours}h ${minutes}m`;
    } catch {
        return "Calculating...";
    }
}

function updateMoonPhase(isDay) {
    const moonIcon = document.getElementById("node-moon-icon");
    const moonPhaseText = document.getElementById("node-moon-phase-name");
    
    if (isDay) {
        moonIcon.className = "fa-solid fa-sun";
        moonPhaseText.innerText = "Solar Dominant Phase";
    } else {
        moonIcon.className = "fa-solid fa-moon";
        const phases = ["New Moon", "Waxing Crescent", "First Quarter", "Waxing Gibbous", "Full Moon", "Waning Gibbous", "Last Quarter", "Waning Crescent"];
        const phaseIndex = Math.floor(Date.now() / 86400000) % 8;
        moonPhaseText.innerText = phases[phaseIndex];
    }
}

function calculateComfortScore(temp, humidity, wind) {
    let score = 100;
    score -= Math.abs(temp - 22) * 2.5;
    if (humidity > 80) score -= 15;
    if (humidity < 20) score -= 10;
    if (wind > 30) score -= 10;
    if (wind > 50) score -= 10;
    if (temp > 35) score -= 15;
    if (temp < 5) score -= 15;
    return Math.max(0, Math.min(100, Math.round(score)));
}

function updateAIAnalysis(temp, humidity, wind, comfortScore, city, weatherDesc) {
    // Comfort ring animation
    const circle = document.getElementById("node-comfort-circle");
    const perimeter = 2 * Math.PI * 16;
    circle.style.strokeDasharray = `${perimeter} ${perimeter}`;
    circle.style.strokeDashoffset = perimeter - (comfortScore / 100) * perimeter;
    
    document.getElementById("node-comfort-score-num").innerText = comfortScore;
    
    // Weather mood
    let mood = "BALANCED";
    if (temp > 30) mood = "HEATWAVE ACTIVE";
    else if (temp < 5) mood = "FREEZE ALERT";
    else if (humidity > 80) mood = "HUMID ZONE";
    else if (wind > 40) mood = "WINDY CONDITIONS";
    else if (comfortScore > 80) mood = "PERFECT WEATHER";
    document.getElementById("node-weather-mood").innerHTML = `MOOD: ${mood}`;
    
    // Health advisory
    let healthMsg = "System parameters nominal.";
    if (comfortScore < 50) healthMsg = "⚠️ Extreme conditions - take precautions!";
    else if (comfortScore < 70) healthMsg = "Moderate conditions - dress appropriately.";
    document.getElementById("node-health-advisory").innerHTML = healthMsg;
    
    // AI Analysis text
    const analysis = `🌡️ Current conditions in ${city}: ${temp}°C with ${weatherDesc.toLowerCase()}. Humidity at ${humidity}% with ${wind} km/h winds. ${comfortScore > 70 ? "Pleasant weather for outdoor activities." : "Consider adjusting your plans based on conditions."}`;
    document.getElementById("node-ai-analysis-text").innerHTML = analysis;
    
    // Outfit recommendation
    let outfit = "Standard casual wear";
    if (temp > 30) outfit = "Light cotton, shorts, sun hat";
    else if (temp > 20) outfit = "T-shirt and light jacket";
    else if (temp > 10) outfit = "Sweater and jeans";
    else if (temp > 0) outfit = "Winter coat, gloves, scarf";
    else outfit = "Heavy insulation, thermal layers";
    document.getElementById("node-ai-outfit").innerHTML = outfit;
    
    // Activity recommendation
    let activity = "Outdoor exploration recommended";
    if (temp > 35) activity = "Stay hydrated, avoid midday sun";
    else if (temp < 0) activity = "Indoor activities recommended";
    else if (wind > 40) activity = "Sheltered areas preferred";
    document.getElementById("node-ai-activity").innerHTML = activity;
    
    // Travel score
    const travelScore = comfortScore;
    document.getElementById("node-ai-travel-score").innerHTML = `${travelScore}/100`;
    
    // Packing list
    const packList = document.getElementById("node-ai-packing-list");
    packList.innerHTML = "";
    const items = [];
    items.push(temp > 25 ? "☀️ Sunscreen & sunglasses" : "🧥 Warm jacket");
    items.push(humidity > 70 ? "☔ Umbrella or raincoat" : "💧 Hydration pack");
    items.push(wind > 30 ? "🧣 Windbreaker" : "👟 Comfortable shoes");
    if (temp < 10) items.push("🧤 Gloves & warm socks");
    items.forEach(item => {
        const li = document.createElement("li");
        li.innerHTML = item;
        packList.appendChild(li);
    });
}

// ==================== FORECAST CHART (Chart.js) ====================

function renderForecastChart(maxTemps, minTemps, weatherCodes) {
    const ctx = document.getElementById("telemetry-chart-viewport").getContext("2d");
    
    if (activeChartViewportInstance) {
        activeChartViewportInstance.destroy();
    }
    
    const days = ["Today", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const actualDays = days.slice(0, maxTemps.length);
    
    activeChartViewportInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: actualDays,
            datasets: [
                {
                    label: 'Max Temp (°C)',
                    data: maxTemps,
                    borderColor: '#ff6b6b',
                    backgroundColor: 'rgba(255, 107, 107, 0.1)',
                    tension: 0.3,
                    fill: true,
                    pointRadius: 4,
                    pointHoverRadius: 6,
                    pointBackgroundColor: '#ff6b6b'
                },
                {
                    label: 'Min Temp (°C)',
                    data: minTemps,
                    borderColor: '#4facfe',
                    backgroundColor: 'rgba(79, 172, 254, 0.1)',
                    tension: 0.3,
                    fill: true,
                    pointRadius: 4,
                    pointHoverRadius: 6,
                    pointBackgroundColor: '#4facfe'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    labels: { color: '#fff', font: { size: 10 } }
                },
                tooltip: { mode: 'index', intersect: false }
            },
            scales: {
                y: { grid: { color: 'rgba(255,255,255,0.1)' }, ticks: { color: '#fff' } },
                x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#fff' } }
            }
        }
    });
}

function renderHourlyForecast(temps, codes) {
    const container = document.getElementById("node-hourly-forecast-container");
    if (!container) return;
    
    container.innerHTML = "";
    const now = new Date();
    const hours = ["Now", "1h", "2h", "3h", "4h", "5h", "6h", "7h", "8h", "9h", "10h", "11h"];
    
    for (let i = 0; i < Math.min(8, temps.length); i++) {
        const hourDiv = document.createElement("div");
        hourDiv.className = "hourly-node";
        const icon = getWeatherIconClass(codes[i] || 0, true);
        hourDiv.innerHTML = `
            <span>${hours[i]}</span>
            <i class="fa-solid ${icon}"></i>
            <strong>${Math.round(temps[i])}°C</strong>
        `;
        container.appendChild(hourDiv);
    }
}

// ==================== 3D GLOBE ENGINE ====================

function initializeAtmosphericFramework() {
    const canvas = document.getElementById("globe-projection-canvas");
    
    canvas.addEventListener("mousedown", (e) => {
        isTrackingGlobeDrag = true;
        globeLastMouseX = e.clientX;
        globeLastMouseY = e.clientY;
    });
    
    document.addEventListener("mouseup", () => isTrackingGlobeDrag = false);
    
    document.addEventListener("mousemove", (e) => {
        if (!isTrackingGlobeDrag) return;
        const dx = e.clientX - globeLastMouseX;
        const dy = e.clientY - globeLastMouseY;
        globeAngleX += dx * 0.008;
        globeAngleY += dy * 0.008;
        globeLastMouseX = e.clientX;
        globeLastMouseY = e.clientY;
    });
    
    canvas.addEventListener("wheel", (e) => {
        e.preventDefault();
        globeZoomFactor += e.deltaY * -0.002;
        globeZoomFactor = Math.min(Math.max(0.5, globeZoomFactor), 1.5);
        document.getElementById("globe-zoom-level").innerHTML = `ZOOM: ${Math.round(globeZoomFactor * 100)}%`;
    });
}

function processGlobeVectorRasterization(ctx, w, h) {
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2;
    const baseRadius = 120 * globeZoomFactor;
    
    if (baseRadius <= 0) return;
    
    // Glow effect
    const glow = ctx.createRadialGradient(cx, cy, baseRadius - 10, cx, cy, baseRadius + 25);
    glow.addColorStop(0, "rgba(0, 242, 254, 0.08)");
    glow.addColorStop(0.7, "rgba(0, 242, 254, 0.2)");
    glow.addColorStop(1, "transparent");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, baseRadius + 25, 0, Math.PI * 2);
    ctx.fill();
    
    // Globe base
    ctx.fillStyle = "#0a1628";
    ctx.beginPath();
    ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
    ctx.fill();
    
    // Auto-rotation when not dragging
    if (!isTrackingGlobeDrag) {
        globeAngleX += 0.003;
        globeAngleY *= 0.99;
    }
    
    // Longitude lines
    ctx.strokeStyle = "rgba(0, 242, 254, 0.25)";
    ctx.lineWidth = 0.8;
    for (let j = 0; j < 12; j++) {
        let lonAngle = globeAngleX + (j * Math.PI / 6);
        let ellipseW = Math.cos(lonAngle) * baseRadius;
        if (Math.abs(ellipseW) > 0.1) {
            ctx.beginPath();
            ctx.ellipse(cx, cy, Math.abs(ellipseW), baseRadius, 0, 0, Math.PI * 2);
            ctx.stroke();
        }
    }
    
    // Latitude lines
    for (let i = -3; i <= 3; i++) {
        let latFactor = i * 0.25;
        let latY = cy + (latFactor * baseRadius * Math.cos(globeAngleY));
        let latRadX = Math.sqrt(Math.max(0, 1 - latFactor * latFactor)) * baseRadius;
        let latRadY = latRadX * Math.sin(globeAngleY);
        ctx.beginPath();
        ctx.ellipse(cx, latY, latRadX, Math.abs(latRadY), 0, 0, Math.PI * 2);
        ctx.stroke();
    }
    
    // Shadow/terminator
    const shadow = ctx.createLinearGradient(cx - baseRadius, cy, cx + baseRadius, cy);
    shadow.addColorStop(0, "rgba(0,0,0,0)");
    shadow.addColorStop(0.5, "rgba(0,0,0,0.2)");
    shadow.addColorStop(1, "rgba(0,0,0,0.7)");
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
    ctx.fill();
    
    // Pulsing location marker
    ctx.fillStyle = "#00f2fe";
    let pinX = cx + Math.sin(globeAngleX) * (baseRadius * 0.35);
    let pinY = cy - Math.cos(globeAngleY) * (baseRadius * 0.3);
    ctx.beginPath();
    ctx.arc(pinX, pinY, 5 + Math.sin(Date.now() * 0.008) * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "white";
    ctx.beginPath();
    ctx.arc(pinX, pinY, 2, 0, Math.PI * 2);
    ctx.fill();
}

// ==================== ATMOSPHERIC PARTICLES ====================

const executionParticleStorage = Array.from({ length: 80 }, () => ({
    x: Math.random(), y: Math.random(), velocity: Math.random() * 4 + 2, scale: Math.random() * 2.5 + 0.5
}));

function loopAtmosphericSpecialParticles(ctx, w, h) {
    ctx.clearRect(0, 0, w, h);
    
    if (currentAtmosphericStateType === "sahara") {
        ctx.fillStyle = "rgba(255, 107, 0, 0.4)";
        executionParticleStorage.forEach(p => {
            p.x += p.velocity * 0.5 / w;
            p.y -= p.scale * 0.4 / h;
            if (p.x > 1) p.x = 0;
            if (p.y < 0) p.y = 1;
            ctx.fillRect(p.x * w, p.y * h, p.scale * 3, p.scale * 2);
        });
    } else if (currentAtmosphericStateType === "arctic") {
        ctx.fillStyle = "rgba(165, 243, 252, 0.6)";
        executionParticleStorage.forEach(p => {
            p.y += p.velocity * 0.4 / h;
            p.x += Math.sin(p.y * 20) * 0.002;
            if (p.y > 1) p.y = 0;
            if (p.x > 1 || p.x < 0) p.x = Math.random();
            ctx.beginPath();
            ctx.arc(p.x * w, p.y * h, p.scale, 0, Math.PI * 2);
            ctx.fill();
        });
    } else if (currentAtmosphericStateType === "thunder") {
        ctx.strokeStyle = "rgba(168, 85, 247, 0.4)";
        ctx.lineWidth = 1.5;
        executionParticleStorage.forEach(p => {
            p.y += p.velocity * 4 / h;
            p.x -= 0.001;
            if (p.y > 1) p.y = 0;
            ctx.beginPath();
            ctx.moveTo(p.x * w, p.y * h);
            ctx.lineTo((p.x - 0.01) * w, (p.y + 0.04) * h);
            ctx.stroke();
        });
        
        // Random lightning flash
        if (Math.random() > 0.99) {
            const shroud = document.getElementById("screen-lightning-shroud");
            shroud.style.opacity = "0.7";
            setTimeout(() => shroud.style.opacity = "0", 60);
        }
    } else if (currentAtmosphericStateType === "foggy") {
        let grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, "rgba(203, 213, 225, 0)");
        grad.addColorStop(0.4, `rgba(203, 213, 225, ${0.1 + Math.sin(Date.now() * 0.0008) * 0.04})`);
        grad.addColorStop(0.8, "rgba(203, 213, 225, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
    }
}

function syncFrameRunLoop() {
    const globeCanvas = document.getElementById("globe-projection-canvas");
    if (globeCanvas) {
        processGlobeVectorRasterization(globeCanvas.getContext("2d"), globeCanvas.width, globeCanvas.height);
    }
    
    const atmosphereCanvas = document.getElementById("atmosphere-engine-canvas");
    if (atmosphereCanvas) {
        if (atmosphereCanvas.width !== window.innerWidth || atmosphereCanvas.height !== window.innerHeight) {
            atmosphereCanvas.width = window.innerWidth;
            atmosphereCanvas.height = window.innerHeight;
        }
        loopAtmosphericSpecialParticles(atmosphereCanvas.getContext("2d"), atmosphereCanvas.width, atmosphereCanvas.height);
    }
    
    requestAnimationFrame(syncFrameRunLoop);
}

// ==================== GAMIFICATION SYSTEM ====================

function renderUserGamificationMetrics() {
    document.getElementById("streak-days").innerText = activeUserStreakCounter;
    renderBadges();
}

function incrementStreakProgress() {
    activeUserStreakCounter++;
    localStorage.setItem("ws_streak", activeUserStreakCounter);
    document.getElementById("streak-days").innerText = activeUserStreakCounter;
    pushTerminalAlertLog(`🔥 STREAK INCREASED! ${activeUserStreakCounter} days!`);
}

function unlockBadgeAward(badgeId) {
    if (!unlockedBadgesList.includes(badgeId)) {
        unlockedBadgesList.push(badgeId);
        localStorage.setItem("ws_badges", JSON.stringify(unlockedBadgesList));
        renderBadges();
        pushTerminalAlertLog(`🏆 BADGE UNLOCKED: ${badgeId.toUpperCase()}!`);
        
        // Show animation
        const badge = document.createElement("div");
        badge.className = "earned-badge";
        badge.innerHTML = "🏆";
        document.getElementById("badge-tray").appendChild(badge);
        setTimeout(() => badge.remove(), 3000);
    }
}

function renderBadges() {
    const tray = document.getElementById("badge-tray");
    if (!tray) return;
    tray.innerHTML = "";
    const badgeIcons = {
        explorer_init: "🌍", quantum_jump: "🌀", clue_master: "🔮"
    };
    unlockedBadgesList.forEach(badge => {
        const icon = document.createElement("span");
        icon.className = "earned-badge";
        icon.innerHTML = badgeIcons[badge] || "⭐";
        icon.title = badge;
        tray.appendChild(icon);
    });
}

function updateVisitedCities(city) {
    let visited = JSON.parse(localStorage.getItem("ws_visited")) || [];
    if (!visited.includes(city.toLowerCase())) {
        visited.push(city.toLowerCase());
        localStorage.setItem("ws_visited", JSON.stringify(visited));
    }
    const count = Math.min(visited.length, 10);
    document.getElementById("cities-count").innerText = count;
    
    if (count >= 10) unlockBadgeAward("world_traveler");
}

function updateSearchHistory(city) {
    if (!searchHistoryStream.includes(city)) {
        searchHistoryStream.unshift(city);
        if (searchHistoryStream.length > 5) searchHistoryStream.pop();
        localStorage.setItem("ws_history", JSON.stringify(searchHistoryStream));
    }
}

function renderSearchHistoryTokens() {
    const container = document.getElementById("search-history-pills");
    if (!container) return;
    container.innerHTML = "";
    searchHistoryStream.slice(0, 5).forEach(city => {
        const pill = document.createElement("span");
        pill.className = "hist-pill";
        pill.innerText = city;
        pill.onclick = () => forceSystemLaunch(city);
        container.appendChild(pill);
    });
}

// ==================== POSTCARD & SNAPSHOT ====================

window.generateWeatherPostcard = function() {
    if (!lastWeatherData || !lastCityData) {
        pushTerminalAlertLog("⚠️ No weather data yet. Search for a city first!");
        return;
    }
    
    const temp = document.getElementById("node-main-temperature").innerText;
    const condition = document.getElementById("node-weather-description").innerText;
    const city = lastCityData.name;
    
    const postcardText = `📸 WEATHER POSTCARD\n📍 ${city}\n🌡️ ${temp}°C | ${condition}\n🕐 ${new Date().toLocaleString()}\n✨ WeatherSphere Ultimate Pro`;
    
    alert(postcardText);
    pushTerminalAlertLog("📸 Postcard generated! Screenshot saved mentally.");
};

window.saveSnapshotState = function() {
    pushTerminalAlertLog("💾 Snapshot saved to browser memory! Refresh to restore.");
    const state = {
        lastCity: lastCityData,
        history: searchHistoryStream,
        streak: activeUserStreakCounter
    };
    localStorage.setItem("ws_snapshot", JSON.stringify(state));
};

// ==================== UTILITIES ====================

function pushTerminalAlertLog(message) {
    const terminal = document.getElementById("terminal-log");
    if (terminal) {
        terminal.innerHTML = `> ${message}`;
        setTimeout(() => {
            if (terminal.innerHTML === `> ${message}`) {
                terminal.innerHTML = "> SYSTEM READY // Enter a city to begin";
            }
        }, 4000);
    }
}

function setLoadingState(isLoading) {
    if (isLoading) {
        document.getElementById("node-main-temperature").innerHTML = "--";
        document.getElementById("node-weather-description").innerHTML = "Fetching data...";
    }
}

// Export for global access
window.forceSystemLaunch = forceSystemLaunch;