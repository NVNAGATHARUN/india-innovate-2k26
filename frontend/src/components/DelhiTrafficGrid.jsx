export default function DelhiTrafficGrid() {
  return (
    <div className="w-full h-full">
      <iframe
        src="/delhi-sim.html"
        title="Delhi AI Traffic City"
        className="w-full h-full border-0 shadow-2xl"
        style={{ minHeight: 600 }}
        allow="accelerometer"
      />
    </div>
  );
}
