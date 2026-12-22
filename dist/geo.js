function decodePath(str) {
  let a = 0,
    b = 0,
    i = 0,
    out = [];
  function read() {
    let bits = 0,
      v = 0,
      n;
    do {
      if (i >= str.length || bits > 30) throw Error("Percorso");
      n = str.charCodeAt(i++) - 63;
      v |= (n & 31) << bits;
      bits += 5;
    } while (n >= 32);
    return v & 1 ? ~(v >> 1) : v >> 1;
  }
  while (i < str.length) {
    a += read();
    b += read();
    out.push([a / 1e6, b / 1e6]);
  }
  return out;
}
function lengthText(km) {
  return km < 1
    ? Math.round(km * 1000) + " m"
    : km.toLocaleString("it-IT", { maximumFractionDigits: 1 }) + " km";
}
function duration(sec) {
  let m = Math.max(1, Math.round(sec / 60));
  return (
    (m >= 60 ? Math.floor(m / 60) + " h " : "") +
    (m % 60 || m < 60 ? (m % 60) + " min" : "")
  );
}
function pointAt(lat, lng) {
  return {
    name: "Punto sulla mappa",
    type: lat.toFixed(5) + ", " + lng.toFixed(5),
    lat,
    lng,
    cat: 10,
  };
}
function parseCoordinate(s) {
  let m = s.match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (m && Math.abs(+m[1]) <= 85.05 && Math.abs(+m[2]) <= 180)
    return pointAt(+m[1], +m[2]);
  return null;
}

if (typeof module !== "undefined") module.exports = { decodePath, lengthText, duration, parseCoordinate };
