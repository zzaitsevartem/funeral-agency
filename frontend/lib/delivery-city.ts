import { useSyncExternalStore } from "react";
import { deliveryCities } from "@/lib/business";

const storageKey = "favorit:delivery-city";
const cities = new Set(deliveryCities.flatMap(({ cities }) => cities));

function subscribe(listener: () => void) {
  window.addEventListener(storageKey, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(storageKey, listener);
    window.removeEventListener("storage", listener);
  };
}

function getCity() {
  const city = window.localStorage.getItem(storageKey) || "";
  return cities.has(city) ? city : "";
}

export function useDeliveryCity() {
  return useSyncExternalStore(subscribe, getCity, () => "");
}

export function setDeliveryCity(city: string) {
  window.localStorage.setItem(storageKey, city);
  window.dispatchEvent(new Event(storageKey));
}
