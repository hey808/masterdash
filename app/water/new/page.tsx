import WaterBuilder from "../WaterBuilder";

export const dynamic = "force-dynamic";
export const metadata = { title: "New water report" };

export default function NewWaterReport() {
  return (
    <>
      <div className="page-head"><h1>New water report</h1></div>
      <WaterBuilder />
    </>
  );
}
