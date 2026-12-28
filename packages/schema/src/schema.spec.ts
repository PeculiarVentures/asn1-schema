import { describe, expect, it, vi } from "vitest";
import { AsnConvert, AsnProp, AsnPropTypes, AsnType, AsnTypeTypes } from "./index";
import { schemaStorage } from "./storage";
import type { IEmptyConstructor } from "./types";

describe("Schema", () => {
  it("extending", () => {
    class Parent {
      @AsnProp({ type: AsnPropTypes.Integer })
      public value = 1;
    }
    class Child extends Parent {
      @AsnProp({ type: AsnPropTypes.Utf8String })
      public name = "test";
    }
    const parentSchema = schemaStorage.get(Parent);
    const childSchema = schemaStorage.get(Child);
    expect(Object.keys(parentSchema.items).length).toBe(1);
    expect(Object.keys(childSchema.items).length).toBe(2);
  });
  it("throw error on a non-existent schema", () => {
    class Parent {
      public value = 1;
    }
    expect(() => {
      schemaStorage.get(Parent);
    }).toThrow();
  });

  it("Null valueBlock does not have toBER", () => {
    // see PR https://github.com/PeculiarVentures/asn1-schema/pull/44

    @AsnType({ type: AsnTypeTypes.Choice })
    class CertStatus {
      @AsnProp({
        type: AsnPropTypes.Null,
        context: 0,
        implicit: true,
      })
      good!: null;

      @AsnProp({
        type: AsnPropTypes.Any,
        context: 1,
        implicit: true,
      })
      revoked!: ArrayBuffer;

      @AsnProp({
        type: AsnPropTypes.Any,
        context: 2,
        implicit: true,
      })
      unknown!: ArrayBuffer;
    }

    const asn = new CertStatus();
    asn.good = null;

    const raw = AsnConvert.serialize(asn);
    expect(Buffer.from(raw).toString("hex")).toBe("8000");

    AsnConvert.parse(raw, CertStatus);

    expect(asn.good).toBe(null);
  });

  it.skip("empty sequence", () => {
    class Test {
      @AsnProp({
        type: AsnPropTypes.Boolean,
        repeated: "sequence",
        optional: true,
      })
      public items?: boolean[];
    }

    const asn = AsnConvert.parse(Buffer.from("30023000", "hex"), Test);
    expect(asn.items).toBeTruthy(); // TODO It throws exception. Looks like asn1js doesn't assign empty structures to schema
  });

  it.each([
    ["OPTIONAL", true],
    ["required", false],
  ])("creates the schema of each nested IMPLICIT structure once (%s)", (_, optional) => {
    const depth = 10;
    let type: IEmptyConstructor = class {};
    AsnType({ type: AsnTypeTypes.Sequence })(type);
    for (let i = 0; i < depth; i++) {
      const parent: IEmptyConstructor = class {};
      AsnProp({ type, context: 0, implicit: true, optional })(parent.prototype, "child");
      type = parent;
    }

    const create = vi.spyOn(schemaStorage, "create");
    try {
      schemaStorage.cache(type);
      expect(create).toHaveBeenCalledTimes(depth + 1);
    } finally {
      create.mockRestore();
    }
  });

  it("skips an absent DEFAULT field whose type is a class", () => {
    class Inner {
      @AsnProp({ type: AsnPropTypes.Integer })
      public value = 1;
    }
    class Test {
      @AsnProp({ type: Inner, defaultValue: new Inner() })
      public inner = new Inner();

      @AsnProp({ type: AsnPropTypes.Utf8String })
      public text = "";
    }

    const absent = AsnConvert.parse(new Uint8Array([0x30, 0x03, 0x0c, 0x01, 0x61]), Test);
    expect(absent.inner.value).toBe(1);
    expect(absent.text).toBe("a");

    const present = AsnConvert.parse(new Uint8Array([0x30, 0x08, 0x30, 0x03, 0x02, 0x01, 0x02, 0x0c, 0x01, 0x61]), Test);
    expect(present.inner.value).toBe(2);
    expect(present.text).toBe("a");
  });

  describe.each([
    ["single", undefined],
    ["SEQUENCE OF", "sequence"],
    ["SET OF", "set"],
  ] as const)("IMPLICIT %s field whose type has no schema", (_, repeated) => {
    it.each([
      ["OPTIONAL", true],
      ["required", false],
    ])("throws when the schema is created (%s)", (_, optional) => {
      class Undecorated {}
      class Test {
        @AsnProp({ type: Undecorated, context: 0, implicit: true, optional, repeated })
        public value!: unknown;
      }

      expect(() => schemaStorage.cache(Test)).toThrow("Cannot get schema for 'Undecorated' target");
    });
  });
});
