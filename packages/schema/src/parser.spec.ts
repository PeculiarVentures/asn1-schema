import { describe, expect, it } from "vitest";
import * as asn1js from "asn1js";
import * as src from "./index";
import type { AsnRepeatTypeString } from "./decorators";

describe("Parser", () => {
  describe("CHOICE constructor defaults", () => {
    class AlternativeB {
      @src.AsnProp({ type: src.AsnPropTypes.Integer })
      public value = 0;
    }

    @src.AsnType({ type: src.AsnTypeTypes.Choice })
    class Test {
      @src.AsnProp({ type: src.AsnPropTypes.Integer, context: 0, implicit: true })
      public alternativeA = 1;

      @src.AsnProp({ type: AlternativeB, context: 1, implicit: true })
      public alternativeB?: AlternativeB;
    }

    it("clears initialized alternatives before assigning the parsed alternative", () => {
      const der = Buffer.from("a103020107", "hex");
      const parsed = src.AsnParser.parse(der, Test);

      expect(parsed.alternativeA).toBeUndefined();
      expect(parsed.alternativeB?.value).toBe(7);
      expect(Buffer.from(src.AsnSerializer.serialize(parsed))).toEqual(der);
    });

    it("preserves an accessor-backed selected alternative", () => {
      @src.AsnType({ type: src.AsnTypeTypes.Choice })
      class AccessorChoice {
        private value?: number;

        public get integer(): number | undefined {
          return this.value;
        }

        public set integer(value: number) {
          if (!Number.isInteger(value)) {
            throw new TypeError("integer must be an integer");
          }
          this.value = value;
        }
      }
      src.AsnProp({ type: src.AsnPropTypes.Integer })(AccessorChoice.prototype, "integer");

      const parsed = src.AsnParser.parse(Buffer.from("020107", "hex"), AccessorChoice);

      expect(parsed.integer).toBe(7);
    });
  });

  describe("Item types of SEQUENCE OF and SET OF", () => {
    describe("SEQUENCE OF OBJECT IDENTIFIER", () => {
      @src.AsnType({ type: src.AsnTypeTypes.Sequence, itemType: src.AsnPropTypes.ObjectIdentifier })
      class Test extends src.AsnArray<string> {}

      it.each([
        ["no items", "3000", []],
        ["OBJECT IDENTIFIER items", "300806022a0306022a04", ["1.2.3", "1.2.4"]],
      ])("parses %s", (_description, hex, expected) => {
        const obj = src.AsnParser.parse(Buffer.from(hex, "hex"), Test);
        expect([...obj]).toEqual(expected);
      });

      it.each([
        ["an INTEGER", "3003020101"],
        ["a RELATIVE-OID", "30050d03010203"],
        ["a UTF8String", "30030c0131"],
        ["a context-specific tag", "300486022a03"],
      ])("rejects %s", (_description, hex) => {
        expect(() => src.AsnParser.parse(Buffer.from(hex, "hex"), Test)).toThrow(src.AsnSchemaValidationError);
      });

      it("reports the index of the wrong item and the expected type", () => {
        expect(() => src.AsnParser.parse(Buffer.from("300706022a03020101", "hex"), Test)).toThrow("Item 1 of the ASN.1 parsed value is not of type ObjectIdentifier.");
      });
    });

    describe("SET OF OBJECT IDENTIFIER", () => {
      @src.AsnType({ type: src.AsnTypeTypes.Set, itemType: src.AsnPropTypes.ObjectIdentifier })
      class Test extends src.AsnArray<string> {}

      it("rejects an INTEGER", () => {
        expect(() => src.AsnParser.parse(Buffer.from("3103020101", "hex"), Test)).toThrow(src.AsnSchemaValidationError);
      });
    });

    // asn1js.Enumerated extends asn1js.Integer
    describe("SEQUENCE OF INTEGER", () => {
      @src.AsnType({ type: src.AsnTypeTypes.Sequence, itemType: src.AsnPropTypes.Integer })
      class Test extends src.AsnArray<number> {}

      it.each([
        ["a BOOLEAN", "30030101ff"],
        ["an ENUMERATED", "30030a0101"],
      ])("rejects %s", (_description, hex) => {
        expect(() => src.AsnParser.parse(Buffer.from(hex, "hex"), Test)).toThrow(src.AsnSchemaValidationError);
      });
    });

    // asn1js.GeneralizedTime extends asn1js.UTCTime
    describe("SEQUENCE OF UTCTime", () => {
      @src.AsnType({ type: src.AsnTypeTypes.Sequence, itemType: src.AsnPropTypes.UTCTime })
      class Test extends src.AsnArray<Date> {}

      it("rejects a GeneralizedTime", () => {
        expect(() => src.AsnParser.parse(Buffer.from("3011180f32303236303130313030303030305a", "hex"), Test)).toThrow(src.AsnSchemaValidationError);
      });
    });

    describe("SEQUENCE OF OCTET STRING", () => {
      @src.AsnType({ type: src.AsnTypeTypes.Sequence, itemType: src.AsnPropTypes.OctetString })
      class Test extends src.AsnArray<ArrayBuffer> {}

      it("accepts a BER constructed OCTET STRING", () => {
        const obj = src.AsnParser.parse(Buffer.from("30052403040161", "hex"), Test);
        expect(obj).toHaveLength(1);
      });
    });

    describe("SEQUENCE OF ANY", () => {
      @src.AsnType({ type: src.AsnTypeTypes.Sequence, itemType: src.AsnPropTypes.Any })
      class Test extends src.AsnArray<ArrayBuffer> {}

      it("accepts items of different types", () => {
        const items = src.AsnParser.parse(Buffer.from("300702010106022a03", "hex"), Test);
        expect(Array.from(items, (item) => Buffer.from(item).toString("hex"))).toEqual(["020101", "06022a03"]);
      });
    });

    describe("AsnArray in a field", () => {
      @src.AsnType({ type: src.AsnTypeTypes.Sequence, itemType: src.AsnPropTypes.ObjectIdentifier })
      class Oids extends src.AsnArray<string> {}

      it("rejects an INTEGER in an OPTIONAL field", () => {
        class Test {
          @src.AsnProp({ type: Oids, optional: true })
          public items?: Oids;
        }

        expect(() => src.AsnParser.parse(Buffer.from("30053003020101", "hex"), Test)).toThrow(src.AsnSchemaValidationError);
      });

      it("rejects an INTEGER in an IMPLICIT field", () => {
        class Test {
          @src.AsnProp({ type: Oids, context: 0, implicit: true })
          public items = new Oids();
        }

        expect(() => src.AsnParser.parse(Buffer.from("3005a003020101", "hex"), Test)).toThrow(src.AsnSchemaValidationError);
      });
    });

    describe("IMPLICIT repeated field", () => {
      const repeatTypes: AsnRepeatTypeString[] = ["sequence", "set"];

      describe.each(repeatTypes)("%s of OBJECT IDENTIFIER", (repeated) => {
        class Test {
          @src.AsnProp({ type: src.AsnPropTypes.ObjectIdentifier, repeated, context: 0, implicit: true })
          public items: string[] = [];
        }

        it("parses an OBJECT IDENTIFIER", () => {
          const { items } = src.AsnParser.parse(Buffer.from("3006a00406022a03", "hex"), Test);
          expect(items).toEqual(["1.2.3"]);
        });

        it.each([
          ["an INTEGER", "3005a003020101"],
          ["a RELATIVE-OID", "3007a0050d03010203"],
        ])("rejects %s", (_description, hex) => {
          expect(() => src.AsnParser.parse(Buffer.from(hex, "hex"), Test)).toThrow(src.AsnSchemaValidationError);
        });
      });

      describe("sequence of ANY", () => {
        class Test {
          @src.AsnProp({ type: src.AsnPropTypes.Any, repeated: "sequence", context: 0, implicit: true })
          public items: ArrayBuffer[] = [];
        }

        it("accepts items of different types", () => {
          const { items } = src.AsnParser.parse(Buffer.from("3009a00702010106022a03", "hex"), Test);
          expect(Array.from(items, (item) => Buffer.from(item).toString("hex"))).toEqual(["020101", "06022a03"]);
        });
      });
    });

    describe("IAsnConvertible items", () => {
      // Doesn't check the type of the `asn` argument
      class Text implements src.IAsnConvertible {
        public value = "";
        public fromASN(asn: asn1js.Utf8String): this {
          this.value = asn.valueBlock.value;
          return this;
        }

        public toASN(): asn1js.Utf8String {
          return new asn1js.Utf8String({ value: this.value });
        }

        public toSchema(name: string): asn1js.Utf8String {
          return new asn1js.Utf8String({ name });
        }
      }

      // The schema has no tag to compare
      class AnyText extends Text {
        public override toSchema(name: string): any {
          return new asn1js.Any({ name });
        }
      }

      describe("AsnArray", () => {
        @src.AsnType({ type: src.AsnTypeTypes.Sequence, itemType: Text })
        class Texts extends src.AsnArray<Text> {}

        @src.AsnType({ type: src.AsnTypeTypes.Sequence, itemType: AnyText })
        class AnyTexts extends src.AsnArray<AnyText> {}

        @src.AsnType({ type: src.AsnTypeTypes.Sequence, itemType: src.OctetString })
        class OctetStrings extends src.AsnArray<src.OctetString> {}

        it("parses items of the declared type", () => {
          const items = src.AsnParser.parse(Buffer.from("30030c0131", "hex"), Texts);
          expect(Array.from(items, (item) => item.value)).toEqual(["1"]);
        });

        it("rejects an INTEGER", () => {
          expect(() => src.AsnParser.parse(Buffer.from("3003020101", "hex"), Texts)).toThrow("Item 0 of the ASN.1 parsed value is not of type Text.");
        });

        it("rejects an INTEGER in place of an OctetString", () => {
          expect(() => src.AsnParser.parse(Buffer.from("3003020101", "hex"), OctetStrings)).toThrow(src.AsnSchemaValidationError);
        });

        it("accepts a BER constructed OCTET STRING", () => {
          expect(src.AsnParser.parse(Buffer.from("30052403040161", "hex"), OctetStrings)).toHaveLength(1);
        });

        it("accepts any item if the schema is ANY", () => {
          expect(src.AsnParser.parse(Buffer.from("30060c0131130132", "hex"), AnyTexts)).toHaveLength(2);
        });
      });

      describe("IMPLICIT repeated field", () => {
        class Test {
          @src.AsnProp({ type: Text, repeated: "sequence", context: 0, implicit: true })
          public items: Text[] = [];
        }

        class OctetStringTest {
          @src.AsnProp({ type: src.OctetString, repeated: "sequence", context: 0, implicit: true })
          public items: src.OctetString[] = [];
        }

        it("parses items of the declared type", () => {
          const { items } = src.AsnParser.parse(Buffer.from("3005a0030c0131", "hex"), Test);
          expect(items).toHaveLength(1);
          expect(items[0].value).toBe("1");
        });

        it("rejects an INTEGER", () => {
          expect(() => src.AsnParser.parse(Buffer.from("3005a003020101", "hex"), Test)).toThrow("Item 0 of the ASN.1 parsed value is not of type Text.");
        });

        it("rejects an INTEGER in place of an OctetString", () => {
          expect(() => src.AsnParser.parse(Buffer.from("3005a003020101", "hex"), OctetStringTest)).toThrow(src.AsnSchemaValidationError);
        });
      });
    });
  });

  describe("IMPLICIT primitive with invalid contents", () => {
    class Test {
      @src.AsnProp({ type: src.AsnPropTypes.ObjectIdentifier, context: 0, implicit: true, optional: true })
      public oid?: string;

      @src.AsnProp({ type: src.AsnPropTypes.BitString, context: 1, implicit: true, optional: true })
      public bits?: ArrayBuffer;

      @src.AsnProp({ type: src.AsnPropTypes.Null, context: 2, implicit: true, optional: true })
      public empty?: null;
    }

    it("parses valid contents", () => {
      expect(src.AsnParser.parse(Buffer.from("300480022a03", "hex"), Test).oid).toBe("1.2.3");
      expect(src.AsnParser.parse(Buffer.from("300481020640", "hex"), Test).bits).toEqual(new Uint8Array([0x40]).buffer);
      expect(src.AsnParser.parse(Buffer.from("30028200", "hex"), Test).empty).toBeNull();
    });

    it("rejects an OBJECT IDENTIFIER with a truncated arc", () => {
      // 0x80 announces another byte, but there is none
      expect(() => src.AsnParser.parse(Buffer.from("3003800180", "hex"), Test)).toThrow("Cannot parse the IMPLICIT ObjectIdentifier value");
    });

    it("rejects a BIT STRING with more than 7 unused bits", () => {
      // The first byte (0x09) is the number of unused bits
      expect(() => src.AsnParser.parse(Buffer.from("300481020900", "hex"), Test)).toThrow("Cannot parse the IMPLICIT BitString value");
    });

    it("rejects a NULL with contents", () => {
      // The length is 1 instead of 0
      expect(() => src.AsnParser.parse(Buffer.from("3003820100", "hex"), Test)).toThrow("Cannot parse the IMPLICIT Null value");
    });

    it("rejects a NULL with contents in an asn1js object", () => {
      // asn1js doesn't set the length of an object that isn't parsed from BER
      const value = new asn1js.Primitive({
        idBlock: { tagClass: 3, tagNumber: 2 },
        valueHex: new Uint8Array([0x00]),
      });

      expect(value.lenBlock.length).toBe(0);
      expect(() => src.AsnParser.fromASN(new asn1js.Sequence({ value: [value] }), Test)).toThrow("Cannot parse the IMPLICIT Null value");
    });
  });

  describe("Empty and absent repeated fields", () => {
    class Item {
      @src.AsnProp({ type: src.AsnPropTypes.Integer })
      public value = 0;
    }

    describe.each([
      ["INTEGER", src.AsnPropTypes.Integer],
      ["a structure", Item],
    ] as const)("items of type %s", (_type, type) => {
      describe.each([
        ["SEQUENCE OF", { repeated: "sequence" }, "30023000"],
        ["SET OF", { repeated: "set" }, "30023100"],
        ["[0] EXPLICIT SEQUENCE OF", { repeated: "sequence", context: 0 }, "3004a0023000"],
        ["[0] IMPLICIT SEQUENCE OF", { repeated: "sequence", context: 0, implicit: true }, "3002a000"],
        ["[0] IMPLICIT SET OF", { repeated: "set", context: 0, implicit: true }, "3002a000"],
      ] as const)("%s", (_field, params, hex) => {
        class Optional {
          @src.AsnProp({ type, ...params, optional: true })
          public items?: unknown[];
        }

        class Required {
          @src.AsnProp({ type, ...params })
          public items!: unknown[];
        }

        it.each([
          ["OPTIONAL", Optional],
          ["required", Required],
        ])("parses an empty %s field as an empty array and serializes it back", (_presence, cls) => {
          const obj = src.AsnParser.parse(Buffer.from(hex, "hex"), cls);

          expect(obj.items).toEqual([]);
          expect(Buffer.from(src.AsnSerializer.serialize(obj)).toString("hex")).toBe(hex);
        });

        it("leaves an absent OPTIONAL field undefined", () => {
          const obj = src.AsnParser.parse(Buffer.from("3000", "hex"), Optional);

          expect(obj.items).toBeUndefined();
        });
      });
    });

    it("parses an empty repeated alternative of a CHOICE", () => {
      @src.AsnType({ type: src.AsnTypeTypes.Choice })
      class Test {
        @src.AsnProp({ type: Item, repeated: "sequence", context: 0 })
        public first?: Item[];

        @src.AsnProp({ type: Item, repeated: "sequence", context: 1 })
        public second?: Item[];
      }

      const obj = src.AsnParser.parse(Buffer.from("a1023000", "hex"), Test);

      expect(obj.first).toBeUndefined();
      expect(obj.second).toEqual([]);
    });

    it("doesn't assign items of the next field to an absent OPTIONAL field", () => {
      class Pair {
        @src.AsnProp({ type: src.AsnPropTypes.Integer })
        public id = 0;

        @src.AsnProp({ type: src.AsnPropTypes.Utf8String })
        public name = "";
      }

      class Test {
        @src.AsnProp({ type: src.AsnPropTypes.Integer, repeated: "sequence", optional: true })
        public items?: number[];

        @src.AsnProp({ type: Pair })
        public pair = new Pair();
      }

      // The INTEGER of `pair` matches the item type of `items`, the UTF8String doesn't
      const obj = src.AsnParser.parse(Buffer.from("300830060201050c0161", "hex"), Test);

      expect(obj.items).toBeUndefined();
      expect(obj.pair.id).toBe(5);
      expect(obj.pair.name).toBe("a");
    });

    describe("IMPLICIT structure with a field of the same name", () => {
      class Nested {
        @src.AsnProp({ type: src.AsnPropTypes.Integer, repeated: "sequence" })
        public items!: number[];
      }

      class Outer {
        @src.AsnProp({ type: src.AsnPropTypes.Integer, repeated: "sequence", optional: true })
        public items?: number[];

        @src.AsnProp({ type: Nested, context: 0, implicit: true, optional: true })
        public nested?: Nested;
      }

      it.each([
        ["[5]", "[]", "30093003020105a0023000", [5], []],
        ["[5]", "[7]", "300c3003020105a0053003020107", [5], [7]],
        ["[5]", "absent", "30053003020105", [5], undefined],
        ["[]", "[7]", "30093000a0053003020107", [], [7]],
        ["absent", "[]", "3004a0023000", undefined, []],
        ["absent", "[7]", "3007a0053003020107", undefined, [7]],
      ])("keeps outer items %s separate from nested items %s", (_outer, _nested, hex, outerItems, nestedItems) => {
        const obj = src.AsnParser.parse(Buffer.from(hex, "hex"), Outer);

        expect(obj.items).toEqual(outerItems);
        expect(obj.nested?.items).toEqual(nestedItems);
        expect(Buffer.from(src.AsnSerializer.serialize(obj)).toString("hex")).toBe(hex);
      });

      it("keeps required outer items when the nested items are empty", () => {
        class RequiredOuter {
          @src.AsnProp({ type: src.AsnPropTypes.Integer, repeated: "sequence" })
          public items!: number[];

          @src.AsnProp({ type: Nested, context: 0, implicit: true })
          public nested!: Nested;
        }

        const obj = src.AsnParser.parse(Buffer.from("30093003020105a0023000", "hex"), RequiredOuter);

        expect(obj.items).toEqual([5]);
        expect(obj.nested.items).toEqual([]);
      });
    });
  });
});
