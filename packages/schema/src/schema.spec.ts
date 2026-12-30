import { describe, expect, it, vi } from "vitest";
import { AsnArray, AsnConvert, AsnProp, AsnPropTypes, AsnType, AsnTypeTypes, OctetString } from "./index";
import { schemaStorage } from "./storage";
import type { IEmptyConstructor } from "./types";

const hex = (data: ArrayBuffer): string => Buffer.from(data).toString("hex");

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

  it("matches a DEFAULT SET by its tag and validates its content", () => {
    @AsnType({ type: AsnTypeTypes.Set })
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

    const present = AsnConvert.parse(new Uint8Array([0x30, 0x08, 0x31, 0x03, 0x02, 0x01, 0x02, 0x0c, 0x01, 0x61]), Test);
    expect(present.inner.value).toBe(2);
    expect(present.text).toBe("a");

    // a SET with a BOOLEAN instead of the INTEGER
    expect(() => AsnConvert.parse(new Uint8Array([0x30, 0x08, 0x31, 0x03, 0x01, 0x01, 0xff, 0x0c, 0x01, 0x61]), Test)).toThrow();
  });

  describe("DEFAULT field whose type is a CHOICE", () => {
    @AsnType({ type: AsnTypeTypes.Choice })
    class Inner {
      @AsnProp({ type: AsnPropTypes.Boolean })
      public flag?: boolean;
    }
    class Test {
      @AsnProp({ type: Inner, defaultValue: new Inner() })
      public inner?: Inner;

      @AsnProp({ type: AsnPropTypes.Utf8String })
      public text = "";
    }

    it("leaves the next field when absent", () => {
      const parsed = AsnConvert.parse(Buffer.from("30030c0161", "hex"), Test);

      expect(parsed.inner).toBeUndefined();
      expect(parsed.text).toBe("a");
    });

    it("parses it when present", () => {
      const parsed = AsnConvert.parse(Buffer.from("30060101ff0c0161", "hex"), Test);

      expect(parsed.inner?.flag).toBe(true);
      expect(parsed.text).toBe("a");
    });
  });

  describe("recursive DEFAULT field", () => {
    class Leaf {
      @AsnProp({ type: AsnPropTypes.Integer })
      public value = 0;
    }

    it.each([
      ["untagged", {}, "30080201013003020102"],
      ["EXPLICIT", { context: 0 }, "300a020101a0053003020102"],
    ])("%s", (_, options, presentHex) => {
      class Node {
        @AsnProp({ type: AsnPropTypes.Integer })
        public value = 0;

        public next?: Node;
      }
      AsnProp({ type: Node, defaultValue: new Leaf(), ...options })(Node.prototype, "next");

      const node = new Node();
      node.value = 1;
      expect(hex(AsnConvert.serialize(node))).toBe("3003020101");
      expect(AsnConvert.parse(Buffer.from("3003020101", "hex"), Node).next).toBeUndefined();

      node.next = new Node();
      node.next.value = 2;
      expect(hex(AsnConvert.serialize(node))).toBe(presentHex);
      const parsed = AsnConvert.parse(Buffer.from(presentHex, "hex"), Node);
      expect(parsed.next).toBeInstanceOf(Node);
      expect(parsed.next?.value).toBe(2);
      expect(parsed.next?.next).toBeUndefined();
    });

    it("repeated", () => {
      class Tree {
        @AsnProp({ type: AsnPropTypes.Integer })
        public value = 0;

        public children?: Tree[];
      }
      class Trees extends AsnArray<Tree> {}
      AsnType({ type: AsnTypeTypes.Sequence, itemType: Tree })(Trees);
      AsnProp({ type: Tree, repeated: "sequence", defaultValue: new Trees() })(Tree.prototype, "children");

      const tree = new Tree();
      tree.value = 1;
      tree.children = new Trees();
      expect(hex(AsnConvert.serialize(tree))).toBe("3003020101");
      expect(AsnConvert.parse(Buffer.from("3003020101", "hex"), Tree).children).toBeUndefined();

      const child = new Tree();
      child.value = 2;
      tree.children = new Trees([child, child]);
      expect(hex(AsnConvert.serialize(tree))).toBe("300f020101300a30030201023003020102");
      const parsed = AsnConvert.parse(AsnConvert.serialize(tree), Tree);
      expect(parsed.children?.map((o) => o.value)).toEqual([2, 2]);
    });

    it("mutual", () => {
      class A {
        @AsnProp({ type: AsnPropTypes.Integer })
        public value = 0;

        public b?: B;
      }
      class B {
        @AsnProp({ type: AsnPropTypes.Integer })
        public value = 0;

        public a?: A;
      }
      AsnProp({ type: B, defaultValue: new Leaf() })(A.prototype, "b");
      AsnProp({ type: A, defaultValue: new Leaf() })(B.prototype, "a");

      const parsed = AsnConvert.parse(Buffer.from("300d02010130080201023003020103", "hex"), A);
      expect(parsed.b?.a?.value).toBe(3);
      expect(parsed.b?.a?.b).toBeUndefined();
      expect(hex(AsnConvert.serialize(parsed))).toBe("300d02010130080201023003020103");
    });
  });

  describe("CHOICE with untagged class alternatives", () => {
    class Struct {
      @AsnProp({ type: AsnPropTypes.Integer })
      public value = 0;
    }

    @AsnType({ type: AsnTypeTypes.Set })
    class StructSet {
      @AsnProp({ type: AsnPropTypes.Integer })
      public value = 0;
    }

    @AsnType({ type: AsnTypeTypes.Choice })
    class Flag {
      @AsnProp({ type: AsnPropTypes.Boolean })
      public flag?: boolean;
    }

    @AsnType({ type: AsnTypeTypes.Choice })
    class Choice {
      @AsnProp({ type: Struct })
      public sequence?: Struct;

      @AsnProp({ type: StructSet })
      public set?: StructSet;

      @AsnProp({ type: Flag })
      public choice?: Flag;

      @AsnProp({ type: Struct, context: 0 })
      public explicit?: Struct;

      @AsnProp({ type: AsnPropTypes.Integer })
      public primitive?: number;
    }

    @AsnType({ type: AsnTypeTypes.Choice })
    class ReversedChoice {
      @AsnProp({ type: AsnPropTypes.Integer })
      public primitive?: number;

      @AsnProp({ type: Struct, context: 0 })
      public explicit?: Struct;

      @AsnProp({ type: Flag })
      public choice?: Flag;

      @AsnProp({ type: StructSet })
      public set?: StructSet;

      @AsnProp({ type: Struct })
      public sequence?: Struct;
    }

    const alternatives: [string, string, object][] = [
      ["SEQUENCE", "3003020105", { sequence: { value: 5 } }],
      ["SET", "3103020105", { set: { value: 5 } }],
      ["CHOICE", "0101ff", { choice: { flag: true } }],
      ["EXPLICIT", "a0053003020105", { explicit: { value: 5 } }],
      ["primitive", "020105", { primitive: 5 }],
    ];

    it.each(alternatives)("parses the %s alternative", (_, encoded, expected) => {
      const parsed = AsnConvert.parse(Buffer.from(encoded, "hex"), Choice);

      expect(parsed).toEqual(expected);
      expect(hex(AsnConvert.serialize(parsed))).toBe(encoded);
    });

    it.each(alternatives)("parses the %s alternative in the reversed declaration order", (_, encoded, expected) => {
      const parsed = AsnConvert.parse(Buffer.from(encoded, "hex"), ReversedChoice);

      expect(parsed).toEqual(expected);
      expect(hex(AsnConvert.serialize(parsed))).toBe(encoded);
    });

    it("rejects a value matching no alternative", () => {
      expect(() => AsnConvert.parse(Buffer.from("0c0161", "hex"), Choice)).toThrow("Data does not match to Choice ASN1 schema");
    });

    it("rejects an alternative with invalid content", () => {
      // a SEQUENCE with a BOOLEAN instead of the INTEGER
      expect(() => AsnConvert.parse(Buffer.from("30030101ff", "hex"), Choice)).toThrow("Data does not match to Struct ASN1 schema");
    });
  });

  describe("CHOICE with an untagged ANY alternative", () => {
    // The tag of an ANY can't be inferred, so it matches every value and the declaration order matters
    it("selects ANY when it is declared before the matching alternative", () => {
      @AsnType({ type: AsnTypeTypes.Choice })
      class Choice {
        @AsnProp({ type: AsnPropTypes.Any })
        public any?: ArrayBuffer;

        @AsnProp({ type: AsnPropTypes.Integer })
        public integer?: number;
      }

      const parsed = AsnConvert.parse(Buffer.from("020105", "hex"), Choice);

      expect(hex(parsed.any!)).toBe("020105");
      expect(parsed.integer).toBeUndefined();
    });

    describe("declared last", () => {
      @AsnType({ type: AsnTypeTypes.Choice })
      class Choice {
        @AsnProp({ type: AsnPropTypes.Integer })
        public integer?: number;

        @AsnProp({ type: AsnPropTypes.Any })
        public any?: ArrayBuffer;
      }

      it("selects the matching alternative", () => {
        const parsed = AsnConvert.parse(Buffer.from("020105", "hex"), Choice);

        expect(parsed.integer).toBe(5);
        expect(parsed.any).toBeUndefined();
      });

      it("selects ANY for the other values", () => {
        const parsed = AsnConvert.parse(Buffer.from("0101ff", "hex"), Choice);

        expect(parsed.integer).toBeUndefined();
        expect(hex(parsed.any!)).toBe("0101ff");
      });
    });
  });

  describe("recursive CHOICE", () => {
    class Struct {
      @AsnProp({ type: AsnPropTypes.Integer })
      public value = 0;
    }

    describe("with context-specific tags", () => {
      @AsnType({ type: AsnTypeTypes.Choice })
      class Filter {
        @AsnProp({ type: Struct })
        public struct?: Struct;

        @AsnProp({ type: Filter, context: 0, implicit: true, repeated: "set" })
        public and?: Filter[];

        @AsnProp({ type: Filter, context: 1 })
        public not?: Filter;
      }

      it.each([
        ["struct", "3003020105", { struct: { value: 5 } }],
        ["and", "a00a30030201053003020106", { and: [{ struct: { value: 5 } }, { struct: { value: 6 } }] }],
        ["not", "a107a1053003020105", { not: { not: { struct: { value: 5 } } } }],
      ])("parses the %s alternative", (_, encoded, expected) => {
        const parsed = AsnConvert.parse(Buffer.from(encoded, "hex"), Filter);

        expect(parsed).toEqual(expected);
        expect(hex(AsnConvert.serialize(parsed))).toBe(encoded);
      });

      it("rejects a value matching no alternative", () => {
        expect(() => AsnConvert.parse(Buffer.from("a1030101ff", "hex"), Filter)).toThrow("Data does not match to Filter ASN1 schema");
      });
    });

    describe("through a SEQUENCE", () => {
      class Node {
        @AsnProp({ type: AsnPropTypes.Integer })
        public value = 0;

        public next?: Link;
      }

      @AsnType({ type: AsnTypeTypes.Choice })
      class Link {
        @AsnProp({ type: Node })
        public node?: Node;

        @AsnProp({ type: AsnPropTypes.Boolean })
        public end?: boolean;
      }
      // Not a decorator on `next`: Link isn't defined yet when Node is declared
      AsnProp({ type: Link })(Node.prototype, "next");

      it.each([
        ["node", "300b02010130060201020101ff", { node: { value: 1, next: { node: { value: 2, next: { end: true } } } } }],
        ["end", "0101ff", { end: true }],
      ])("parses the %s alternative", (_, encoded, expected) => {
        const parsed = AsnConvert.parse(Buffer.from(encoded, "hex"), Link);

        expect(parsed).toEqual(expected);
        expect(hex(AsnConvert.serialize(parsed))).toBe(encoded);
      });

      it("rejects a value matching no alternative", () => {
        // the next field is a UTF8String
        expect(() => AsnConvert.parse(Buffer.from("30060201010c0161", "hex"), Link)).toThrow("Data does not match to Link ASN1 schema");
      });
    });

    describe("without a tag", () => {
      class First {
        public second?: Second;

        @AsnProp({ type: AsnPropTypes.Integer })
        public integer?: number;
      }

      @AsnType({ type: AsnTypeTypes.Choice })
      class Second {
        @AsnProp({ type: First })
        public first?: First;

        @AsnProp({ type: AsnPropTypes.Boolean })
        public boolean?: boolean;
      }
      // Not decorators on First: Second isn't defined yet when First is declared
      AsnProp({ type: Second })(First.prototype, "second");
      AsnType({ type: AsnTypeTypes.Choice })(First);

      it.each([
        ["own", "020105", { integer: 5 }],
        ["nested", "0101ff", { second: { boolean: true } }],
      ])("parses the %s alternative", (_, encoded, expected) => {
        const parsed = AsnConvert.parse(Buffer.from(encoded, "hex"), First);

        expect(parsed).toEqual(expected);
        expect(hex(AsnConvert.serialize(parsed))).toBe(encoded);
      });

      it("rejects a value matching no alternative", () => {
        expect(() => AsnConvert.parse(Buffer.from("0c0161", "hex"), First)).toThrow("Data does not match to First ASN1 schema");
      });

      it("ignores an alternative which is the CHOICE itself", () => {
        @AsnType({ type: AsnTypeTypes.Choice })
        class Self {
          @AsnProp({ type: Self })
          public self?: Self;

          @AsnProp({ type: AsnPropTypes.Integer })
          public integer?: number;
        }

        expect(AsnConvert.parse(Buffer.from("020105", "hex"), Self)).toEqual({ integer: 5 });
      });
    });
  });

  describe("OPTIONAL field whose type is a CHOICE", () => {
    class Struct {
      @AsnProp({ type: AsnPropTypes.Integer })
      public value = 0;
    }

    @AsnType({ type: AsnTypeTypes.Choice })
    class Flag {
      @AsnProp({ type: AsnPropTypes.Boolean })
      public flag?: boolean;
    }

    describe("untagged alternatives", () => {
      @AsnType({ type: AsnTypeTypes.Choice })
      class Choice {
        @AsnProp({ type: AsnPropTypes.Integer })
        public primitive?: number;

        @AsnProp({ type: OctetString })
        public convertible?: OctetString;

        @AsnProp({ type: AsnPropTypes.Integer, repeated: "sequence" })
        public sequenceOf?: number[];

        @AsnProp({ type: AsnPropTypes.Integer, repeated: "set" })
        public setOf?: number[];

        @AsnProp({ type: Flag })
        public choice?: Flag;
      }

      class Test {
        @AsnProp({ type: Choice, optional: true })
        public choice?: Choice;

        @AsnProp({ type: AsnPropTypes.Utf8String, optional: true })
        public text?: string;
      }

      it.each([
        ["primitive", "30060201050c0161", { primitive: 5 }],
        ["convertible", "30060401050c0161", { convertible: new OctetString([5]) }],
        ["SEQUENCE OF", "300830030201050c0161", { sequenceOf: [5] }],
        ["SET OF", "300831030201050c0161", { setOf: [5] }],
        ["CHOICE", "30060101ff0c0161", { choice: { flag: true } }],
      ])("parses a %s", (_, encoded, expected) => {
        const parsed = AsnConvert.parse(Buffer.from(encoded, "hex"), Test);

        expect(parsed.choice).toEqual(expected);
        expect(parsed.text).toBe("a");
        expect(hex(AsnConvert.serialize(parsed))).toBe(encoded);
      });

      it("leaves the next field when absent", () => {
        const parsed = AsnConvert.parse(Buffer.from("30030c0161", "hex"), Test);

        expect(parsed.choice).toBeUndefined();
        expect(parsed.text).toBe("a");
      });

      it("rejects a value matching no alternative", () => {
        // an ENUMERATED before the text
        expect(() => AsnConvert.parse(Buffer.from("30060a01010c0161", "hex"), Test)).toThrow("Data does not match to Test ASN1 schema");
      });
    });

    describe("context-specific alternatives", () => {
      @AsnType({ type: AsnTypeTypes.Choice })
      class Choice {
        @AsnProp({ type: AsnPropTypes.Integer, context: 0, implicit: true })
        public implicitPrimitive?: number;

        @AsnProp({ type: Struct, context: 1, implicit: true })
        public implicitSequence?: Struct;

        @AsnProp({ type: AsnPropTypes.Integer, context: 2, implicit: true, repeated: "sequence" })
        public implicitSequenceOf?: number[];

        @AsnProp({ type: AsnPropTypes.Integer, context: 3 })
        public explicitPrimitive?: number;
      }

      class Test {
        @AsnProp({ type: Choice, optional: true })
        public choice?: Choice;

        @AsnProp({ type: AsnPropTypes.Integer, context: 4, implicit: true, optional: true })
        public next?: number;
      }

      it.each([
        ["IMPLICIT primitive", "3006800105840107", { implicitPrimitive: 5 }],
        ["IMPLICIT SEQUENCE", "3008a103020105840107", { implicitSequence: { value: 5 } }],
        ["IMPLICIT SEQUENCE OF", "3008a203020105840107", { implicitSequenceOf: [5] }],
        ["EXPLICIT primitive", "3008a303020105840107", { explicitPrimitive: 5 }],
      ])("parses an %s", (_, encoded, expected) => {
        const parsed = AsnConvert.parse(Buffer.from(encoded, "hex"), Test);

        expect(parsed.choice).toEqual(expected);
        expect(parsed.next).toBe(7);
        expect(hex(AsnConvert.serialize(parsed))).toBe(encoded);
      });

      it("leaves the next field when absent", () => {
        const parsed = AsnConvert.parse(Buffer.from("3003840107", "hex"), Test);

        expect(parsed.choice).toBeUndefined();
        expect(parsed.next).toBe(7);
      });
    });

    describe("SEQUENCE alternative", () => {
      @AsnType({ type: AsnTypeTypes.Choice })
      class Choice {
        @AsnProp({ type: Struct })
        public struct?: Struct;
      }

      class Test {
        @AsnProp({ type: Choice, optional: true })
        public choice?: Choice;

        @AsnProp({ type: AsnPropTypes.Utf8String, optional: true })
        public text?: string;
      }

      it("leaves the next field when absent", () => {
        const parsed = AsnConvert.parse(Buffer.from("30030c0161", "hex"), Test);

        expect(parsed.choice).toBeUndefined();
        expect(parsed.text).toBe("a");
      });

      it("parses it when present", () => {
        const parsed = AsnConvert.parse(Buffer.from("300830030201050c0161", "hex"), Test);

        expect(parsed.choice?.struct?.value).toBe(5);
        expect(parsed.text).toBe("a");
      });

      it("rejects invalid content", () => {
        // a SEQUENCE with a BOOLEAN instead of the INTEGER
        expect(() => AsnConvert.parse(Buffer.from("300830030101ff0c0161", "hex"), Test)).toThrow("Data does not match to Struct ASN1 schema");
      });
    });

    describe("EXPLICIT field", () => {
      class Test {
        @AsnProp({ type: Flag, context: 0, optional: true })
        public choice?: Flag;
      }

      it("parses it when present", () => {
        const parsed = AsnConvert.parse(Buffer.from("3005a0030101ff", "hex"), Test);

        expect(parsed.choice?.flag).toBe(true);
      });

      it("rejects a value matching no alternative", () => {
        expect(() => AsnConvert.parse(Buffer.from("3005a003020101", "hex"), Test)).toThrow("Data does not match to Test ASN1 schema");
      });
    });

    describe("repeated field", () => {
      class Test {
        @AsnProp({ type: Flag, repeated: "sequence", optional: true })
        public choices?: Flag[];

        @AsnProp({ type: Struct, optional: true })
        public struct?: Struct;
      }

      it("leaves a SEQUENCE of another type to the next field when absent", () => {
        const parsed = AsnConvert.parse(Buffer.from("30053003020105", "hex"), Test);

        expect(parsed.choices).toBeUndefined();
        expect(parsed.struct?.value).toBe(5);
      });

      it("parses it when present", () => {
        const parsed = AsnConvert.parse(Buffer.from("300d30060101ff0101003003020105", "hex"), Test);

        expect(parsed.choices?.map((o) => o.flag)).toEqual([true, false]);
        expect(parsed.struct?.value).toBe(5);
      });
    });

    it("supports recursive types", () => {
      class Node {
        @AsnProp({ type: AsnPropTypes.Integer })
        public value = 0;

        public next?: Link;
      }

      @AsnType({ type: AsnTypeTypes.Choice })
      class Link {
        @AsnProp({ type: Node, context: 0, implicit: true })
        public node?: Node;
      }
      // Not a decorator on `next`: Link isn't defined yet when Node is declared
      AsnProp({ type: Link, optional: true })(Node.prototype, "next");

      const parsed = AsnConvert.parse(Buffer.from("3008020101a003020102", "hex"), Node);

      expect(parsed.next?.node?.value).toBe(2);
      expect(parsed.next?.node?.next).toBeUndefined();
    });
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
