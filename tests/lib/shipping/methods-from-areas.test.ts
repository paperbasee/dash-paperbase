import { describe, expect, it } from "vitest";
import { methodsFromAreas } from "@/lib/shipping/methods-from-areas";
import type { ShippingArea, ShippingAreaOption } from "@/types";

const option = (method_public_id: string, name: string, is_active = true): ShippingAreaOption => ({
  method_public_id,
  name,
  is_active,
  price: "60.00",
  free_from: null,
  bands: [],
});

const area = (public_id: string, options: ShippingAreaOption[]): ShippingArea => ({
  public_id,
  name: public_id,
  delivery_time: "",
  is_default: false,
  is_active: true,
  options,
});

describe("methodsFromAreas (the Classic order pages' delivery method list)", () => {
  it("lists each method once, in the order the areas give them", () => {
    const areas = [
      area("dhaka", [option("m-standard", "Standard"), option("m-express", "Express")]),
      area("outside", [option("m-standard", "Standard"), option("m-pickup", "Pickup")]),
    ];
    expect(methodsFromAreas(areas)).toEqual([
      { public_id: "m-standard", name: "Standard" },
      { public_id: "m-express", name: "Express" },
      { public_id: "m-pickup", name: "Pickup" },
    ]);
  });

  it("keeps a method that is switched off in one area but on in another", () => {
    const areas = [
      area("dhaka", [option("m-express", "Express", false)]),
      area("outside", [option("m-express", "Express", true)]),
    ];
    expect(methodsFromAreas(areas)).toEqual([{ public_id: "m-express", name: "Express" }]);
  });

  it("leaves out a method switched off in every area", () => {
    const areas = [area("dhaka", [option("m-old", "Old", false), option("m-standard", "Standard")])];
    expect(methodsFromAreas(areas)).toEqual([{ public_id: "m-standard", name: "Standard" }]);
  });

  it("gives nothing for no areas", () => {
    expect(methodsFromAreas([])).toEqual([]);
  });
});
