export default function AITrafficGrid() {
  return (
    <div className="w-full h-full">
      <iframe
        src="/traffic-sim.html"
        title="AI Traffic Grid"
        className="w-full h-full border-0"
        style={{ minHeight: 500 }}
        allow="accelerometer"
      />
    </div>
  );
}
