// ======================
// CONFIG – YAHAN APNI RAPIDAPI KEY DAALO
// ======================

const RAPIDAPI_HOST = "aerodatabox.p.rapidapi.com";

// 👉 is string ko apni asli RapidAPI key se replace karo
const RAPIDAPI_KEY = "05120d0619mshbf8a5b27be89422p1f835bjsn00ec12905763";


// ======================
// DOM ELEMENTS
// ======================

const form = document.getElementById("searchForm");
const statusEl = document.getElementById("searchStatus");
const resultsEl = document.getElementById("apiResults");
const fromInput = document.getElementById("from");
const toInput = document.getElementById("to");
const dateInput = document.getElementById("date");
const passengersInput = document.getElementById("passengers");
const classInput = document.getElementById("cls");


// ======================
// HELPER FUNCTIONS
// ======================

// Status pill (green / red message)
function setStatus(type, text) {
  if (!text) {
    statusEl.innerHTML = "";
    return;
  }

  const cls =
    type === "error" ? "error" : type === "success" ? "success" : "";

  statusEl.innerHTML = `
    <div class="pill ${cls}">
      <span class="dot"></span>
      <span>${text}</span>
    </div>
  `;
}

// Generic fetch to AeroDataBox with optional query params
async function aeroFetch(path, params = null) {
  let url = `https://${RAPIDAPI_HOST}${path}`;

  if (params) {
    const qs = new URLSearchParams(params);
    url += `?${qs.toString()}`;
  }

  const res = await fetch(url, {
    method: "GET",
    headers: {
      "X-RapidAPI-Key": RAPIDAPI_KEY,
      "X-RapidAPI-Host": RAPIDAPI_HOST
    }
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`API ${res.status} – ${text}`);
  }

  return res.json();
}


// ======================
// 1) AIRPORT SEARCH
//    /airports/search/term?q={term}&limit=5
// ======================

async function findAirport(term) {
  const data = await aeroFetch("/airports/search/term", {
    q: term,
    limit: 5
  });

  // Kabhi array deta hai, kabhi { items: [] }
  const items = Array.isArray(data) ? data : data.items;

  if (!items || items.length === 0) return null;

  const a = items.find((x) => x.iata && x.iata.length > 0) || items[0];

  return {
    name: a.name || a.shortName || "",
    iata: a.iata || "",
    icao: a.icao || "",
    city: a.municipalityName || a.city || "",
    country: a.countryCode || ""
  };
}


// ======================
// 2) DISTANCE + FLIGHT TIME
//    /airports/iata/DEL/distance-time/DXB
// ======================

async function getDistanceTime(fromIata, toIata) {
  return aeroFetch(
    `/airports/iata/${encodeURIComponent(
      fromIata
    )}/distance-time/${encodeURIComponent(toIata)}`,
    {
      flightTimeModel: "ML01" // optional parameter
    }
  );
}


// ======================
// 3) RESULT CARD BANANA
// ======================

function renderResultCard({ from, to, date, passengers, travelClass, distance }) {
  let distanceText = "N/A";
  let timeText = "N/A";
  let priceText = "₹--";

  if (distance && typeof distance.distanceKm === "number") {
    const km = distance.distanceKm;
    distanceText = `${km.toLocaleString("en-IN")} km`;

    // sample price: 5₹ per km, minimum 1000
    const base = Math.max(1000, Math.round(km * 5));
    priceText = `₹${base.toLocaleString("en-IN")}`;
  }

  if (distance && (distance.flightTime || distance.flightTimeFormatted)) {
    timeText = distance.flightTime || distance.flightTimeFormatted;
  }

  const html = `
    <article class="result-card">
      <div class="result-route">
        ${from.city || from.name || from.iata} → ${to.city || to.name || to.iata}
        <span class="result-codes">(${from.iata || from.icao} → ${to.iata || to.icao})</span>
      </div>

      <div class="result-sub">
        ${from.name || "Unknown origin"} • ${to.name || "Unknown destination"}
      </div>

      <div class="result-main-row">
        <div>
          <div class="result-label">Estimated one-way fare</div>
          <div class="result-price">${priceText}</div>
        </div>
      </div>

      <div class="result-meta">
        <div><strong>Distance:</strong> ${distanceText}</div>
        <div><strong>Duration:</strong> ${timeText}</div>
        <div><strong>Date:</strong> ${date}</div>
        <div><strong>Passengers:</strong> ${passengers}</div>
        <div><strong>Class:</strong> ${travelClass}</div>
      </div>
    </article>
  `;

  resultsEl.insertAdjacentHTML("beforeend", html);
}


// ======================
// 4) FORM SUBMIT HANDLER
// ======================

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const fromText = fromInput.value.trim();
  const toText = toInput.value.trim();
  const date = dateInput.value;
  const passengers = passengersInput.value;
  const travelClass = classInput.value;

  if (!fromText || !toText || !date) {
    alert("Please fill From, To & Date.");
    return;
  }

  resultsEl.innerHTML = "";
  setStatus("loading", "Searching airports & fetching distance / time...");

  try {
    const [fromAirport, toAirport] = await Promise.all([
      findAirport(fromText),
      findAirport(toText)
    ]);

    if (!fromAirport || !toAirport) {
      setStatus(
        "error",
        "Airport nahi mila. City + code likho, jaise 'Delhi DEL', 'Dubai DXB'."
      );
      return;
    }

    if (!fromAirport.iata || !toAirport.iata) {
      setStatus(
        "error",
        "Kisi ek airport ka IATA code missing hai. Dusra airport try karo."
      );
      return;
    }

    const distance = await getDistanceTime(fromAirport.iata, toAirport.iata);

    renderResultCard({
      from: fromAirport,
      to: toAirport,
      date,
      passengers,
      travelClass,
      distance
    });

    setStatus("success", "Result loaded successfully.");

    // last search save
    try {
      localStorage.setItem(
        "flysmartLastSearch",
        JSON.stringify({ from: fromText, to: toText, date })
      );
    } catch (_) {}
  } catch (err) {
    console.error(err);
    setStatus(
      "error",
      "API error: " +
        (err && err.message
          ? err.message
          : "RapidAPI key / network check karo.")
    );
  }
});


// ======================
// 5) PREFILL LAST SEARCH
// ======================

(function prefillLastSearch() {
  try {
    const raw = localStorage.getItem("flysmartLastSearch");
    if (!raw) return;
    const data = JSON.parse(raw);
    if (data.from) fromInput.value = data.from;
    if (data.to) toInput.value = data.to;
    if (data.date) dateInput.value = data.date;
  } catch (_) {}
})();
