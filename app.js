// --- Konfigurasi Tema (Light / Dark Mode) ---
const body = document.body;
const themeToggle = document.getElementById('themeToggle');
let isDarkMode = true; // Default bawaan

// URL Tiles dari CartoDB untuk Light dan Dark Mode
const darkTiles = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';
const lightTiles = 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';

// --- Inisialisasi Peta ---
var map = L.map('map', { zoomControl: false }).setView([-2.5489, 118.0149], 5);
L.control.zoom({ position: 'bottomright' }).addTo(map);

// Inisialisasi layer peta dengan mode gelap
var tileLayer = L.tileLayer(darkTiles, {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
    subdomains: 'abcd',
    maxZoom: 19
}).addTo(map);

// --- Logika Toggle Tema ---
themeToggle.addEventListener('click', () => {
    isDarkMode = !isDarkMode;
    if (isDarkMode) {
        body.setAttribute('data-theme', 'dark');
        themeToggle.innerHTML = '<i class="fa-solid fa-sun"></i>';
        tileLayer.setUrl(darkTiles);
    } else {
        body.setAttribute('data-theme', 'light');
        themeToggle.innerHTML = '<i class="fa-solid fa-moon"></i>';
        tileLayer.setUrl(lightTiles);
    }
});

// --- Variabel Global ---
var currentPolygonLayer = null;
var currentMarkerLayer = null;
var searchHistory = [];

// --- Elemen DOM ---
var searchInput = document.getElementById('searchInput');
var searchButton = document.getElementById('searchButton');
var loadingIndicator = document.getElementById('loading');
var historyList = document.getElementById('historyList');

// Elemen Infografis
var infoPanel = document.getElementById('infoPanel');
var infoImage = document.getElementById('infoImage');
var infoTitle = document.getElementById('infoTitle');
var infoDesc = document.getElementById('infoDesc');
var infoArea = document.getElementById('infoArea');

// --- Pencarian API Nominatim ---
function performSearch(query) {
    if (!query) return;
    loadingIndicator.classList.remove('hidden');

    // Menambah countrycodes=id khusus Indonesia sesuai instruksi
    var url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&polygon_geojson=1&countrycodes=id`;

    fetch(url)
        .then(res => res.json())
        .then(data => {
            loadingIndicator.classList.add('hidden');
            if (data.length > 0) {
                var result = data[0];
                if (result.geojson && (result.geojson.type === 'Polygon' || result.geojson.type === 'MultiPolygon')) {
                    displayOnMap(result);
                    addToHistory(result);
                    // Ambil deskripsi Wikipedia setelah peta tampil
                    fetchInfographics(result.name || result.display_name.split(',')[0]);
                } else {
                    alert('Data batas wilayah (poligon) tidak tersedia untuk pencarian ini. Coba sertakan kata "Kabupaten" atau "Kota".');
                }
            } else {
                alert(`Wilayah "${query}" tidak ditemukan di Indonesia.`);
            }
        })
        .catch(err => {
            loadingIndicator.classList.add('hidden');
            console.error('Error Nominatim:', err);
            alert('Gagal menghubungi server untuk pencarian.');
        });
}

// --- Fetch API Wikipedia untuk Infografis ---
function fetchInfographics(regionName) {
    // Menghapus imbuhan administratif umum agar Wikipedia lebih mudah menemukan artikelnya
    var cleanName = regionName.replace(/Kabupaten|Kota/gi, '').trim();
    var wikiUrl = `https://id.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanName)}`;

    // Tampilkan panel dengan loading text
    infoPanel.classList.remove('hidden');
    infoTitle.innerText = regionName;
    infoDesc.innerText = "Mengambil data infografis dari Wikipedia...";
    infoImage.classList.add('hidden');

    fetch(wikiUrl)
        .then(res => res.json())
        .then(data => {
            // Wikipedia mengembalikan not_found jika tidak ada halaman
            if (data.type !== 'https://mediawiki.org/wiki/HyperSwitch/errors/not_found' && data.extract) {
                infoDesc.innerText = data.extract;
                if (data.thumbnail && data.thumbnail.source) {
                    infoImage.src = data.thumbnail.source;
                    infoImage.classList.remove('hidden');
                }
            } else {
                infoDesc.innerText = "Informasi mendetail belum tersedia di Wikipedia Indonesia untuk wilayah ini.";
            }
        })
        .catch(err => {
            console.error('Error Wikipedia API:', err);
            infoDesc.innerText = "Gagal mengambil data infografis karena masalah jaringan.";
        });
}

// --- Menampilkan Poligon dan Marker ke Peta ---
function displayOnMap(result) {
    if (currentPolygonLayer) map.removeLayer(currentPolygonLayer);
    if (currentMarkerLayer) map.removeLayer(currentMarkerLayer);

    var centroid = turf.centroid(result.geojson);
    var centerLatLng = [centroid.geometry.coordinates[1], centroid.geometry.coordinates[0]];
    
    var areaSqMeters = turf.area(result.geojson);
    var areaKm2 = (areaSqMeters / 1000000).toLocaleString('id-ID', { maximumFractionDigits: 2 });
    
    // Update data area ke UI Infografis
    infoArea.innerText = `${areaKm2} km²`;

    currentPolygonLayer = L.geoJSON(result.geojson, {
        style: {
            color: '#3b82f6',
            weight: 2,
            fillColor: '#60a5fa',
            fillOpacity: 0.15
        }
    }).addTo(map);

    var customIcon = L.divIcon({
        className: 'custom-div-icon',
        html: `<div style="background-color:#3b82f6; width:14px; height:14px; border-radius:50%; border:3px solid #fff; box-shadow: 0 0 12px rgba(59, 130, 246, 0.9);"></div>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10]
    });

    currentMarkerLayer = L.marker(centerLatLng, {icon: customIcon}).addTo(map);
    currentMarkerLayer.bindPopup(`
        <b>${result.name || 'Wilayah'}</b><br>
        Luas: <b>${areaKm2} km²</b>
    `).openPopup();

    map.flyToBounds(currentPolygonLayer.getBounds(), { padding: [30, 30], duration: 1.5 });
}

// --- Mengelola Riwayat Pencarian ---
function addToHistory(result) {
    var areaSqMeters = turf.area(result.geojson);
    var areaKm2 = (areaSqMeters / 1000000).toLocaleString('id-ID', { maximumFractionDigits: 2 });
    var shortName = result.name || result.display_name.split(',')[0];

    // Mencegah duplikat di riwayat
    var isExist = searchHistory.find(item => item.place_id === result.place_id);
    if (!isExist) {
        searchHistory.unshift({
            place_id: result.place_id,
            name: shortName,
            display_name: result.display_name,
            area: areaKm2,
            raw_data: result
        });
        renderHistoryUI();
    }
}

function renderHistoryUI() {
    historyList.innerHTML = '';
    searchHistory.forEach((item, index) => {
        var li = document.createElement('li');
        li.className = 'history-item';
        li.style.animationDelay = `${index * 0.08}s`;
        li.innerHTML = `
            <div class="area-title">${item.name}</div>
            <div class="area-stats"><i class="fa-solid fa-chart-area"></i> ${item.area} km²</div>
            <div style="font-size:11px; color:var(--text-muted); margin-top:6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                ${item.display_name}
            </div>
        `;
        
        // Klik history memunculkan data ke peta dan infografis lagi
        li.addEventListener('click', () => {
            displayOnMap(item.raw_data);
            fetchInfographics(item.name);
        });
        
        historyList.appendChild(li);
    });
}

// --- Event Listener ---
searchButton.addEventListener('click', () => performSearch(searchInput.value.trim()));
searchInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') performSearch(searchInput.value.trim());
});
