// The names written on the globe of the real Earth (three/earthglobe.js; only with ?tierra=1). Baked by docs/planes/mapa/tierra/esfera/
// bake-names.py: do not edit by hand. Their texts: src/lang, earth.geo.<id>.
// Towns and their places: Natural Earth 10 m, ne_10m_populated_places (naturalearthdata.com), public domain. Continents, oceans and
// seas: names from Natural Earth 10 m, ne_10m_geography_regions_polys and ne_10m_geography_marine_polys, public domain; where they
// are written, and the countries, by hand.
// Of each: its id, longitude and latitude (degrees), and how much it matters (0 the most: shown from farther away)
export const NAMES = {
  continent: [
    ['africa', 19, 6, 0], ['europe', 18, 51, 0], ['asia', 93, 47, 0], ['north_america', -102, 47, 0], ['south_america', -59, -11, 0], ['australia', 134, -25, 0],
    ['antarctica', 40, -79, 0],
  ],
  ocean: [
    ['atlantic_ocean', -38, 29, 0], ['south_atlantic', -16, -26, 0], ['pacific_ocean', -155, 14, 0], ['south_pacific', -125, -32, 0], ['western_pacific', 158, 22, 0], ['indian_ocean', 79, -18, 0],
    ['arctic_ocean', -160, 80, 0], ['southern_ocean', 90, -61, 0],
  ],
  sea: [
    ['mediterranean_sea', 18, 34.6, 1], ['caribbean_sea', -75, 15, 1], ['gulf_of_mexico', -90, 25, 1], ['hudson_bay', -86, 59.5, 1], ['black_sea', 34.5, 43.3, 2], ['caspian_sea', 50.7, 42, 2],
    ['red_sea', 38, 20.5, 2], ['arabian_sea', 64, 15, 1], ['bay_of_bengal', 88, 14, 1], ['south_china_sea', 114, 13, 1], ['philippine_sea', 132, 19, 1], ['sea_of_japan', 135, 40.5, 2],
    ['sea_of_okhotsk', 149, 54, 1], ['coral_sea', 155, -17, 1], ['tasman_sea', 161, -38, 1], ['north_sea', 3, 56.3, 2], ['baltic_sea', 19.5, 57, 2], ['bay_of_biscay', -4.5, 45, 2],
    ['balearic_sea', 1.6, 40.2, 3], ['alboran_sea', -3.3, 35.9, 3],
  ],
  country: [
    ['russia', 96, 63, 1], ['canada', -107, 58, 1], ['united_states', -99, 39.5, 1], ['china', 103, 35, 1], ['brazil', -52, -9, 1], ['india', 78.5, 22, 1],
    ['argentina', -65.5, -36, 1], ['kazakhstan', 67, 48, 1], ['algeria', 2.6, 28.5, 1], ['mexico', -103, 24.5, 1], ['greenland', -41, 74, 1], ['indonesia', 114, -2, 1],
    ['congo_kinshasa', 23, -3, 1], ['saudi_arabia', 45, 23.5, 1], ['mongolia', 103.5, 46.7, 1], ['libya', 17.5, 26.8, 1], ['iran', 54.5, 32.8, 1], ['peru', -75, -8.5, 1],
    ['sudan', 30, 16.5, 1], ['south_africa', 23.5, -30, 1], ['spain', -4.4, 39.6, 1], ['france', 2.6, 46.6, 2], ['germany', 10.3, 51.1, 2], ['italy', 12.7, 42.9, 2],
    ['united_kingdom', -1.6, 53.4, 2], ['portugal', -8.1, 39.7, 2], ['poland', 19.3, 52.1, 2], ['ukraine', 31.6, 49, 2], ['turkey', 35, 39, 2], ['sweden', 15.3, 62.5, 2],
    ['norway', 9, 61, 2], ['finland', 26, 63.6, 2], ['iceland', -18.7, 64.9, 2], ['morocco', -6.4, 31.8, 2], ['egypt', 29.2, 26.4, 2], ['mali', -3, 18.5, 2],
    ['niger', 9, 17.5, 2], ['chad', 18.5, 15, 2], ['nigeria', 8, 9.6, 2], ['ethiopia', 39.5, 8.4, 2], ['kenya', 37.8, 0.4, 2], ['tanzania', 34.7, -6.4, 2],
    ['angola', 17.6, -12.4, 2], ['namibia', 17.3, -22, 2], ['madagascar', 46.6, -19.6, 2], ['iraq', 43.2, 33, 2], ['pakistan', 68.8, 29.2, 2], ['afghanistan', 66, 33.8, 2],
    ['myanmar', 96, 21.5, 2], ['thailand', 101, 15.6, 2], ['vietnam', 107.8, 14.2, 2], ['philippines', 122, 12, 2], ['japan', 138.3, 36.6, 2], ['south_korea', 127.9, 36.4, 2],
    ['papua_new_guinea', 144, -6.6, 2], ['new_zealand', 171.5, -43.5, 2], ['colombia', -73, 4, 2], ['venezuela', -65.6, 7, 2], ['bolivia', -64.6, -17, 2], ['chile', -70.5, -28, 2],
    ['paraguay', -58.4, -23.2, 2], ['uruguay', -56, -32.9, 2], ['cuba', -78.6, 21.7, 2],
  ],
  city: [
    ['tokyo', 139.75, 35.69, 1], ['new_york', -74, 40.72, 1], ['mexico_city', -99.13, 19.44, 1], ['mumbai', 72.88, 19.07, 1], ['sao_paulo', -46.63, -23.56, 1], ['delhi', 77.23, 28.67, 1],
    ['shanghai', 121.43, 31.22, 1], ['buenos_aires', -58.43, -34.61, 1], ['los_angeles', -118.23, 34.05, 1], ['cairo', 31.25, 30.05, 1], ['beijing', 116.39, 39.9, 1], ['moscow', 37.61, 55.75, 1],
    ['istanbul', 28.97, 41.02, 1], ['paris', 2.35, 48.86, 1], ['lagos', 3.39, 6.45, 1], ['jakarta', 106.83, -6.17, 1], ['london', -0.12, 51.5, 1], ['lima', -77.05, -12.05, 1],
    ['kinshasa', 15.31, -4.33, 1], ['madrid', -3.69, 40.4, 1], ['sydney', 151.21, -33.87, 1], ['johannesburg', 28.03, -26.17, 1], ['bogota', -74.09, 4.6, 1], ['santiago', -70.65, -33.44, 1],
    ['singapore', 103.85, 1.29, 1], ['melbourne', 144.97, -37.82, 1], ['vancouver', -123.12, 49.28, 1], ['nairobi', 36.81, -1.28, 1], ['perth', 115.84, -31.95, 1], ['rome', 12.48, 41.9, 2],
    ['berlin', 13.4, 52.52, 2], ['lisbon', -9.15, 38.72, 2], ['athens', 23.73, 37.99, 2], ['algiers', 3.05, 36.77, 2], ['casablanca', -7.62, 33.6, 2], ['tunis', 10.18, 36.8, 2],
    ['chicago', -87.64, 41.85, 2], ['toronto', -79.39, 43.66, 2], ['miami', -80.23, 25.79, 2], ['havana', -82.37, 23.13, 2], ['caracas', -66.92, 10.5, 2], ['rio_de_janeiro', -43.21, -22.91, 2],
    ['cape_town', 18.43, -33.92, 2], ['baghdad', 44.39, 33.34, 2], ['tehran', 51.42, 35.67, 2], ['karachi', 66.99, 24.87, 2], ['dhaka', 90.41, 23.73, 2], ['bangkok', 100.51, 13.75, 2],
    ['manila', 120.98, 14.61, 2], ['seoul', 127, 37.57, 2], ['hong_kong', 114.18, 22.31, 2], ['osaka', 135.5, 34.69, 2], ['auckland', 174.76, -36.85, 2], ['brisbane', 153.03, -27.45, 2],
    ['dakar', -17.48, 14.72, 2], ['addis_ababa', 38.7, 9.04, 2], ['riyadh', 46.72, 24.63, 2], ['dubai', 55.29, 25.21, 2], ['kyiv', 30.51, 50.44, 2], ['saint_petersburg', 30.31, 59.94, 2],
    ['stockholm', 18.07, 59.32, 2], ['dublin', -6.26, 53.35, 2], ['houston', -95.35, 29.74, 2], ['denver', -104.99, 39.74, 2], ['montreal', -73.59, 45.5, 2], ['anchorage', -149.89, 61.21, 2],
    ['brasilia', -47.92, -15.78, 2], ['novosibirsk', 82.96, 55.03, 2], ['vladivostok', 131.91, 43.13, 2], ['honolulu', -157.86, 21.3, 2], ['darwin', 130.85, -12.43, 2], ['barcelona', 2.18, 41.39, 2],
    ['valencia', -0.4, 39.49, 3], ['seville', -5.98, 37.41, 3], ['zaragoza', -0.89, 41.65, 3], ['bilbao', -2.93, 43.25, 3], ['malaga', -4.42, 36.72, 3], ['murcia', -1.13, 37.98, 3],
    ['palma_de_mallorca', 2.65, 39.57, 3], ['porto', -8.62, 41.15, 3], ['toulouse', 1.45, 43.62, 3], ['bordeaux', -0.6, 44.85, 3], ['marseille', 5.37, 43.29, 3], ['a_coruna', -8.42, 43.33, 3],
    ['valladolid', -4.75, 41.65, 3], ['oran', -0.62, 35.71, 3], ['tangier', -5.81, 35.78, 3], ['granada', -3.59, 37.16, 3], ['castellon_de_la_plana', -0.05, 39.97, 4], ['alicante', -0.48, 38.35, 4],
    ['tarragona', 1.25, 41.12, 4], ['cordoba', -4.77, 37.88, 4], ['vigo', -8.73, 42.22, 4], ['gijon', -5.67, 43.53, 4], ['pamplona', -1.65, 42.82, 4], ['salamanca', -5.67, 40.97, 4],
    ['albacete', -1.87, 39, 4], ['cartagena', -0.98, 37.6, 4], ['almeria', -2.43, 36.83, 4], ['badajoz', -6.97, 38.88, 4], ['burgos', -3.68, 42.35, 4], ['santander', -3.8, 43.38, 4],
    ['leon', -5.57, 42.58, 4], ['huelva', -6.93, 37.25, 4], ['montpellier', 3.87, 43.61, 4], ['perpignan', 2.9, 42.7, 4], ['logrono', -2.43, 42.47, 4], ['toledo', -4.02, 39.87, 4],
    ['cadiz', -6.29, 36.52, 4],
  ],
};
