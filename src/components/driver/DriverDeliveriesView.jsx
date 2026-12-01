import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, MapPin, Phone, Printer, RefreshCw, Truck } from "lucide-react";
import { apiFetch, formatCurrency, formatDateTime } from "../../lib/api";
import { LocationMap } from "../LocationMap";

const DriverDeliveriesView = ({ user, onOpenDeliveryReference }) => {
  const [deliveries, setDeliveries] = useState([]);
  const [station, setStation] = useState(null);
  const [scopeFilter, setScopeFilter] = useState("mine");
  const [statusFilter, setStatusFilter] = useState("All");
  const [selectedDeliveryId, setSelectedDeliveryId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [collectOrder, setCollectOrder] = useState(null);
  const [collectAmount, setCollectAmount] = useState("");
  const [collectMethod, setCollectMethod] = useState("Cash");

  const loadAll = async () => {
    setLoading(true);
    setError("");
    try {
      const [delRes, stRes] = await Promise.all([
        apiFetch("/api/deliveries"),
        apiFetch("/api/station")
      ]);
      const list = Array.isArray(delRes.deliveries) ? delRes.deliveries : [];
      setDeliveries(list);
      setStation(stRes.station || null);
      if (list.length > 0 && !selectedDeliveryId) {
        const myFirst = list.find(
          (d) => String(d.assigned_personnel || "").toLowerCase() === String(user.name || "").toLowerCase()
        );
        setSelectedDeliveryId((myFirst || list[0]).id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load deliveries.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const isMine = (d) =>
    String(d.assigned_personnel || "").trim().toLowerCase() === String(user?.name || "").trim().toLowerCase();

  const myDeliveriesCount = useMemo(
    () => deliveries.filter((d) => isMine(d)).length,
    [deliveries, user?.name]
  );

  const scopedDeliveries = useMemo(() => {
    const base = scopeFilter === "mine" ? deliveries.filter((d) => isMine(d)) : deliveries;
    return statusFilter === "All" ? base : base.filter((d) => d.status === statusFilter);
  }, [deliveries, scopeFilter, statusFilter, user?.name]);

  const selectedDelivery = useMemo(
    () => scopedDeliveries.find((d) => d.id === selectedDeliveryId) || scopedDeliveries[0] || null,
    [scopedDeliveries, selectedDeliveryId]
  );

  const mapPins = useMemo(() => {
    const pins = [];
    if (station) {
      pins.push({
        id: "station",
        label: station.name,
        sublabel: "Starting Station",
        address: station.address,
        lat: station.lat,
        lng: station.lng,
        kind: "station"
      });
    }
    const items = selectedDelivery ? [selectedDelivery] : scopedDeliveries;
    for (const d of items) {
      if (d.lat && d.lng) {
        pins.push({
          id: `del-${d.id}`,
          label: `${d.delivery_no} · ${d.customer_name}`,
          sublabel: `${d.status} · Assigned: ${d.assigned_personnel}`,
          address: d.address || "",
          barangay: d.barangay,
          lat: d.lat,
          lng: d.lng,
          kind: d.status === "Delivered" ? "delivered" : "pending"
        });
      }
    }
    return pins;
  }, [station, selectedDelivery, scopedDeliveries]);

  const updateStatus = async (d, nextStatus) => {
    setError("");
    setSuccess("");
    try {
      await apiFetch(`/api/deliveries/${d.id}`, {
        method: "PUT",
        body: JSON.stringify({ status: nextStatus })
      });
      setSuccess(`Updated ${d.delivery_no} status to ${nextStatus}.`);
      const balance = Math.max(0, Number(d.order_total || 0) - Number(d.amount_paid || 0));
      if (nextStatus === "Delivered" && balance > 0) {
        setCollectOrder(d);
        setCollectAmount(String(balance));
      }
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update delivery status.");
    }
  };

  const claimDelivery = async (d) => {
    setError("");
    setSuccess("");
    try {
      await apiFetch(`/api/deliveries/${d.id}`, {
        method: "PUT",
        body: JSON.stringify({ assigned_personnel: user.name })
      });
      setSuccess(`Assigned ${d.delivery_no} to ${user.name}.`);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to claim delivery.");
    }
  };

  const handleCollectPayment = async (e) => {
    e.preventDefault();
    if (!collectOrder) return;
    setError("");
    try {
      await apiFetch("/api/payments", {
        method: "POST",
        body: JSON.stringify({
          order_id: collectOrder.order_id,
          amount: Number(collectAmount),
          method: collectMethod
        })
      });
      setSuccess(`Recorded payment collected for ${collectOrder.order_no}.`);
      setCollectOrder(null);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to record payment.");
    }
  };

  const statusTextColor = (status) => {
    switch (status) {
      case "Delivered":
        return "text-emerald-700";
      case "Out for Delivery":
        return "text-sky-700";
      case "Preparing":
        return "text-amber-700";
      case "Cancelled":
        return "text-red-700";
      default:
        return "text-slate-700";
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Driver Delivery Queue
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Signed in as <span className="font-semibold text-slate-900">{user.name}</span>. View assigned stops, update delivery progress, and inspect saved customer map pins.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => onOpenDeliveryReference("")}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-sky-700"
          >
            <Printer className="h-4 w-4" />
            Printable Reference Sheet
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {success}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setScopeFilter("mine")}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              scopeFilter === "mine" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Assigned to Me ({myDeliveriesCount})
          </button>
          <button
            type="button"
            onClick={() => setScopeFilter("all")}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              scopeFilter === "all" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            All Deliveries ({deliveries.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {["All", "Pending", "Preparing", "Out for Delivery", "Delivered"].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === st ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading deliveries...
        </div>
      ) : scopedDeliveries.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-700">
            {scopeFilter === "mine"
              ? "No deliveries are currently assigned to your account."
              : "No delivery orders match the selected status filter."}
          </p>
          {scopeFilter === "mine" && deliveries.length > 0 && (
            <button
              type="button"
              onClick={() => setScopeFilter("all")}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              View All Deliveries ({deliveries.length})
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 space-y-3">
            {scopedDeliveries.map((d) => {
              const balance = Math.max(0, Number(d.order_total || 0) - Number(d.amount_paid || 0));
              const isSelected = selectedDelivery?.id === d.id;
              return (
                <div
                  key={d.id}
                  onClick={() => setSelectedDeliveryId(d.id)}
                  className={`cursor-pointer rounded-xl border p-5 space-y-3 transition-colors ${
                    isSelected ? "border-sky-600 bg-sky-50/30" : "border-slate-200 bg-white hover:bg-slate-50"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-slate-900">{d.delivery_no}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-600">{d.order_no}</span>
                    </div>
                    <span className={`font-semibold ${statusTextColor(d.status)}`}>
                      {d.status}
                    </span>
                  </div>

                  <div>
                    <div className="text-sm font-semibold text-slate-900">{d.customer_name}</div>
                    <div className="mt-0.5 text-xs text-slate-600">
                      {d.address} {d.barangay ? `(${d.barangay})` : ""}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Truck className="h-3.5 w-3.5 text-slate-400" />
                      {d.assigned_personnel}
                    </span>
                    {d.customer_contact && (
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Phone className="h-3.5 w-3.5 text-slate-400" />
                        {d.customer_contact}
                      </span>
                    )}
                    <span className="font-mono tabular-nums text-slate-500">
                      {formatDateTime(d.scheduled_datetime)}
                    </span>
                  </div>

                  {Array.isArray(d.items) && d.items.length > 0 && (
                    <div className="border-t border-slate-100 pt-2 text-xs text-slate-700 space-y-0.5">
                      {d.items.map((it) => (
                        <div key={it.id} className="flex justify-between">
                          <span>{it.quantity}× {it.product_name}</span>
                          <span className="font-mono tabular-nums">{formatCurrency(it.line_total)}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {balance > 0 && d.status !== "Cancelled" && (
                    <div className="text-xs font-semibold text-amber-700 font-mono tabular-nums">
                      Balance to Collect: {formatCurrency(balance)} ({d.payment_status})
                    </div>
                  )}
                  {d.notes && <div className="text-xs text-slate-500">Note: {d.notes}</div>}

                  <div
                    className="flex flex-wrap items-center gap-2 pt-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onOpenDeliveryReference(d.share_token)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <MapPin className="h-3.5 w-3.5 text-sky-600" />
                      Map Sheet
                    </button>

                    {d.assigned_personnel === "Unassigned" && d.status !== "Delivered" && d.status !== "Cancelled" && (
                      <button
                        type="button"
                        onClick={() => claimDelivery(d)}
                        className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100"
                      >
                        Claim Delivery
                      </button>
                    )}

                    {d.status === "Pending" && (
                      <button
                        type="button"
                        onClick={() => updateStatus(d, "Preparing")}
                        className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                      >
                        Mark Preparing
                      </button>
                    )}

                    {d.status === "Preparing" && (
                      <button
                        type="button"
                        onClick={() => updateStatus(d, "Out for Delivery")}
                        className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                      >
                        Out for Delivery
                      </button>
                    )}

                    {d.status === "Out for Delivery" && (
                      <button
                        type="button"
                        onClick={() => updateStatus(d, "Delivered")}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark Delivered
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-6 lg:sticky lg:top-20 space-y-4">
            {selectedDelivery && (
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">
                      Selected Destination Map
                    </div>
                    <h2 className="font-display text-base font-bold text-slate-900">
                      {selectedDelivery.customer_name} ({selectedDelivery.delivery_no})
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {selectedDelivery.address}
                      {selectedDelivery.barangay ? ` · ${selectedDelivery.barangay}` : ""}
                    </p>
                  </div>
                  <span className={`text-xs font-bold ${statusTextColor(selectedDelivery.status)}`}>
                    {selectedDelivery.status}
                  </span>
                </div>

                <LocationMap
                  centerLat={selectedDelivery.lat || station?.lat || 10.1935}
                  centerLng={selectedDelivery.lng || station?.lng || 122.8586}
                  zoom={15}
                  pins={mapPins}
                  heightClass="h-[380px]"
                />
              </div>
            )}
          </div>
        </div>
      )}

      {collectOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleCollectPayment}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-sm font-semibold text-slate-900">
              Record Payment Collected — {collectOrder.order_no}
            </h3>
            <p className="text-xs text-slate-600">
              Delivery was marked Delivered. Record cash or GCash collected from {collectOrder.customer_name}.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Amount Collected (₱)
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={collectAmount}
                onChange={(e) => setCollectAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Payment Method
              </label>
              <select
                value={collectMethod}
                onChange={(e) => setCollectMethod(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                <option value="Cash">Cash</option>
                <option value="GCash">GCash</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCollectOrder(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium"
              >
                Record Later
              </button>
              <button
                type="submit"
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
              >
                Save Payment
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export { DriverDeliveriesView };
