import FitParser from "fit-file-parser";
export async function read(array) {
  let result = await new FitParser({ force: false, mode: "list" }).parseAsync(
    array.buffer.slice(array.byteOffset, array.byteOffset + array.byteLength),
  );
  return (result.records || [])
    .filter(
      (r) =>
        Number.isFinite(r.position_lat) && Number.isFinite(r.position_long),
    )
    .map((r) => [
      r.position_lat,
      r.position_long,
      r.enhanced_altitude ?? r.altitude ?? null,
    ]);
}
