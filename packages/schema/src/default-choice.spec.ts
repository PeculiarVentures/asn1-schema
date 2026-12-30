import * as asn1js from "asn1js";
import { describe, expect, it } from "vitest";
import { AsnChoiceType, AsnConstructedOctetStringConverter, AsnConvert, AsnProp, AsnPropTypes, AsnSchemaValidationError, AsnType, AsnTypeTypes, OctetString } from "./index";

const bytes = (hex: string) => Buffer.from(hex, "hex");
const hex = (value: ArrayBuffer) => Buffer.from(value).toString("hex");

function envelope<T>(type: new () => T, defaultValue: T) {
  class Envelope {
    @AsnProp({ type, defaultValue })
    public choice = defaultValue;

    @AsnProp({ type: AsnPropTypes.Utf8String })
    public text = "";
  }
  return Envelope;
}

@AsnType({ type: AsnTypeTypes.Set })
class SetValue {
  @AsnProp({ type: AsnPropTypes.Boolean })
  public flag = false;
}

@AsnChoiceType()
class Scalar {
  @AsnProp({ type: AsnPropTypes.Integer })
  public integer?: number;
}

@AsnChoiceType()
class Value extends Scalar {
  @AsnProp({ type: AsnPropTypes.Integer, context: 0, implicit: true })
  public implicit?: number;

  @AsnProp({ type: AsnPropTypes.Boolean, context: 1 })
  public explicit?: boolean;

  @AsnProp({ type: AsnPropTypes.Integer, repeated: "sequence" })
  public list?: number[];

  @AsnProp({ type: SetValue })
  public set?: SetValue;
}

class SequenceValue {
  @AsnProp({ type: AsnPropTypes.Integer })
  public number = 0;
}

@AsnChoiceType()
class Structured {
  @AsnProp({ type: AsnPropTypes.Integer })
  public integer?: number;

  @AsnProp({ type: SequenceValue })
  public sequence?: SequenceValue;
}

@AsnChoiceType()
class Nested {
  @AsnProp({ type: AsnPropTypes.Boolean })
  public flag?: boolean;

  @AsnProp({ type: Value })
  public inner?: Value;
}

const defaultValue = Object.assign(new Value(), { integer: 0 });
const WithValue = envelope(Value, defaultValue);
const WithStructure = envelope(Structured, Object.assign(new Structured(), { integer: 0 }));
const WithNested = envelope(Nested, Object.assign(new Nested(), { flag: false }));

class DefaultLast {
  @AsnProp({ type: AsnPropTypes.Utf8String })
  public text = "";

  @AsnProp({ type: Value, defaultValue })
  public choice = defaultValue;
}

describe("DEFAULT CHOICE", () => {
  it.each([
    ["before a distinct tag", WithValue],
    ["before a distinct tag with a SEQUENCE alternative", WithStructure],
    ["before a distinct tag with a nested CHOICE", WithNested],
    ["as the last component", DefaultLast],
  ] as const)("preserves the default when omitted %s", (_, type) => {
    const parsed = AsnConvert.parse<{ choice: unknown; text: string }>(bytes("30030c0178"), type);
    expect(parsed.choice).toBe(new type().choice);
    expect(parsed.text).toBe("x");
    expect(hex(AsnConvert.serialize(parsed))).toBe("30030c0178");
  });

  it.each([
    ["INTEGER", WithValue, "30060201070c0178", { integer: 7 }],
    ["SEQUENCE", WithStructure, "300830030201070c0178", { sequence: { number: 7 } }],
    ["SEQUENCE OF", WithValue, "300b30060201070201080c0178", { list: [7, 8] }],
    ["SET", WithValue, "300831030101ff0c0178", { set: { flag: true } }],
    ["[0] IMPLICIT", WithValue, "30068001070c0178", { implicit: 7 }],
    ["[1] EXPLICIT", WithValue, "3008a1030101ff0c0178", { explicit: true }],
    ["nested CHOICE", WithNested, "30068001070c0178", { inner: { implicit: 7 } }],
    ["last component", DefaultLast, "30060c0178020107", { integer: 7 }],
  ] as const)("parses and round-trips a present %s", (_, type, input, choice) => {
    const parsed = AsnConvert.parse<{ choice: unknown; text: string }>(bytes(input), type);
    expect(parsed.choice).toMatchObject(choice);
    expect(parsed.text).toBe("x");
    expect(hex(AsnConvert.serialize(parsed))).toBe(input);
  });

  it.each([
    ["an unlisted OBJECT IDENTIFIER tag", "300606012a0c0178"],
    ["an undeclared context tag around the SEQUENCE contents", "3008a2030201070c0178"],
    ["a SEQUENCE with a BOOLEAN in place of INTEGER", "300830030101ff0c0178"],
  ])("rejects %s", (_, input) => {
    expect(() => AsnConvert.parse(bytes(input), WithStructure)).toThrow(AsnSchemaValidationError);
  });

  it("parses a recursive CHOICE whose leaf omits its DEFAULT", () => {
    class Branch {
      public child?: Recursive;

      public flag = false;
    }

    @AsnChoiceType()
    class Recursive {
      @AsnProp({ type: AsnPropTypes.Null })
      public end?: null;

      @AsnProp({ type: Branch })
      public branch?: Branch;
    }

    const fallback = Object.assign(new Recursive(), { end: null });
    AsnProp({ type: Recursive, defaultValue: fallback })(Branch.prototype, "child");
    AsnProp({ type: AsnPropTypes.Boolean })(Branch.prototype, "flag");
    const type = envelope(Recursive, fallback);
    const input = "300d300830030101ff0101ff0c0178";
    const parsed = AsnConvert.parse(bytes(input), type);
    expect(parsed.choice.branch).toEqual({ child: { branch: { child: undefined, flag: true }, end: undefined }, flag: true });
    expect(parsed.text).toBe("x");
    expect(hex(AsnConvert.serialize(parsed))).toBe(input);
  });

  it("falls back when flattening an untagged CHOICE cycle", () => {
    class Cyclic extends Scalar {}
    AsnChoiceType()(Cyclic);
    AsnProp({ type: Cyclic })(Cyclic.prototype, "cycle");
    const type = envelope(Cyclic, Object.assign(new Cyclic(), { integer: 0 }));
    const input = "30060201070c0178";
    const parsed = AsnConvert.parse(bytes(input), type);
    expect(parsed.choice.integer).toBe(7);
    expect(parsed.text).toBe("x");
    expect(hex(AsnConvert.serialize(parsed))).toBe(input);
  });

  it.each([
    ["ANY", AsnPropTypes.Any],
    [
      "a convertible with no fixed tag",
      class OpenValue {
        private value: asn1js.AsnType = new asn1js.Null();

        public toSchema(name: string) {
          return new asn1js.Any({ name });
        }

        public fromASN(value: asn1js.AsnType) {
          this.value = value;
          return this;
        }

        public toASN() {
          return this.value;
        }
      },
    ],
  ] as const)("falls back for %s", (_, alternative) => {
    class OpenChoice extends Scalar {}
    AsnChoiceType()(OpenChoice);
    AsnProp({ type: alternative })(OpenChoice.prototype, "open");
    const type = envelope(OpenChoice, Object.assign(new OpenChoice(), { integer: 0 }));
    // A distinct tag for the open alternative, followed by UTF8String.
    const input = "300606012a0c0178";
    const parsed = AsnConvert.parse(bytes(input), type);
    expect(parsed.choice).toHaveProperty("open");
    expect(parsed.text).toBe("x");
    expect(hex(AsnConvert.serialize(parsed))).toBe(input);
  });

  describe("BER constructed strings", () => {
    class ConstructedOctets extends OctetString {
      public override toSchema(name: string) {
        return new asn1js.OctetString({ name, isConstructed: true });
      }
    }

    @AsnChoiceType()
    class Strings {
      @AsnProp({ type: AsnPropTypes.Integer })
      public integer?: number;

      @AsnProp({ type: ConstructedOctets, converter: AsnConstructedOctetStringConverter })
      public octets?: OctetString;

      @AsnProp({ type: AsnPropTypes.OctetString, repeated: "sequence", context: 0, implicit: true, converter: AsnConstructedOctetStringConverter })
      public implicit?: OctetString[];
    }

    const type = envelope(Strings, Object.assign(new Strings(), { integer: 0 }));
    it.each([
      ["OCTET STRING", "300824030401610c0178", "30060401610c0178", (value: Strings) => value.octets],
      ["[0] IMPLICIT SEQUENCE OF OCTET STRING", "300aa00524030401610c0178", "3008a0030401610c0178", (value: Strings) => value.implicit?.[0]],
    ] as const)("preserves a constructed string in %s", (_, input, normalized, selected) => {
      const parsed = AsnConvert.parse(bytes(input), type);
      expect(selected(parsed.choice)?.buffer).toEqual(Uint8Array.of(0x61).buffer);
      expect(parsed.text).toBe("x");
      expect(hex(AsnConvert.serialize(parsed))).toBe(normalized);
    });
  });

  describe("other CHOICE components", () => {
    class Optional {
      @AsnProp({ type: Scalar, optional: true })
      public choice?: Scalar;

      @AsnProp({ type: AsnPropTypes.Utf8String })
      public text = "";
    }

    class Tagged {
      @AsnProp({ type: Value, defaultValue, context: 2 })
      public choice = defaultValue;

      @AsnProp({ type: AsnPropTypes.Utf8String })
      public text = "";
    }

    it.each([
      ["OPTIONAL present", Optional, "30060201070c0178", 7],
      ["OPTIONAL with an unrecognized value", Optional, "300606012a0c0178", undefined],
      ["tagged DEFAULT omitted", Tagged, "30030c0178", 0],
      ["tagged DEFAULT present", Tagged, "3008a2030201070c0178", 7],
    ] as const)("preserves %s behavior", (_, type, input, integer) => {
      const parsed = AsnConvert.parse(bytes(input), type);
      expect(parsed.choice?.integer).toBe(integer);
      expect(parsed.text).toBe("x");
    });
  });
});
