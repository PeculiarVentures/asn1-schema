import { describe, expect, it } from "vitest";
import { AsnArray, AsnParser, AsnProp, AsnPropTypes, AsnSerializer, AsnType, AsnTypeTypes } from "./index";

function serialize(value: unknown): string {
  return Buffer.from(AsnSerializer.serialize(value)).toString("hex");
}

describe("Repeated DEFAULT fields", () => {
  class Item {
    @AsnProp({ type: AsnPropTypes.Integer })
    public value: number;

    public constructor(value = 0) {
      this.value = value;
    }
  }

  it.each([
    ["SEQUENCE OF INTEGER", { type: AsnPropTypes.Integer, repeated: "sequence" }, [], [], [2], "30053003020102"],
    ["[0] IMPLICIT SET OF INTEGER", { type: AsnPropTypes.Integer, repeated: "set", context: 0, implicit: true }, [1], [1], [2], "3005a003020102"],
    ["[1] EXPLICIT SET OF Item", { type: Item, repeated: "set", context: 1 }, [new Item(1)], [new Item(1)], [new Item(2)], "3009a10731053003020102"],
  ] as const)("omits equal values and round trips different values for %s", (_name, options, defaultValue, equal, different, hex) => {
    class Model {
      @AsnProp({ ...options, defaultValue })
      public items: readonly (number | Item)[] = defaultValue;
    }

    const model = new Model();
    model.items = equal;
    expect(serialize(model)).toBe("3000");

    model.items = different;
    expect(serialize(model)).toBe(hex);
    const parsed = AsnParser.parse(Buffer.from(hex, "hex"), Model);
    expect(parsed.items).toEqual(different);
    expect(serialize(parsed)).toBe(hex);
  });

  const defaultItems = [1];
  class WithFollowingField {
    @AsnProp({ type: AsnPropTypes.Integer, repeated: "sequence", defaultValue: defaultItems })
    public items = defaultItems;

    @AsnProp({ type: AsnPropTypes.Boolean })
    public flag = false;
  }

  it.each([
    ["omitted", "30030101ff", [1], "30030101ff"],
    ["present and different", "300830030201020101ff", [2], "300830030201020101ff"],
    ["present and equal", "300830030201010101ff", [1], "30030101ff"],
  ] as const)("parses a DEFAULT field that is %s before a following field", (_name, input, items, output) => {
    const model = AsnParser.parse(Buffer.from(input, "hex"), WithFollowingField);
    expect(model.items).toEqual(items);
    expect(model.flag).toBe(true);
    expect(serialize(model)).toBe(output);
  });

  @AsnType({ type: AsnTypeTypes.Sequence, itemType: AsnPropTypes.Integer })
  class Integers extends AsnArray<number> {}

  it.each([
    ["AsnArray default", Integers.from([1]), [1], [2]],
    ["AsnArray value", [1], Integers.from([1]), Integers.from([2])],
    ["AsnArray default and value", Integers.from([1]), Integers.from([1]), Integers.from([2])],
  ])("compares repeated fields with an %s", (_name, defaultValue, equal, different) => {
    class Model {
      @AsnProp({ type: AsnPropTypes.Integer, repeated: "sequence", defaultValue })
      public items = equal;
    }

    const model = new Model();
    expect(serialize(model)).toBe("3000");
    model.items = different;
    expect(serialize(model)).toBe("30053003020102");
  });

  it("keeps the standalone comparison when both values are an AsnArray", () => {
    @AsnType({ type: AsnTypeTypes.Set, itemType: AsnPropTypes.Integer })
    class IntegerSet extends AsnArray<number> {}

    class Model {
      @AsnProp({ type: AsnPropTypes.Integer, repeated: "sequence", defaultValue: Integers.from([1]) })
      public items: AsnArray<number> = IntegerSet.from([1]);
    }

    expect(serialize(new Model())).toBe("30053003020101");
  });

  it("serializes recursive types", () => {
    class Tree {
      public children: Tree[] = [];
    }
    AsnProp({ type: Tree, repeated: "sequence", defaultValue: [] })(Tree.prototype, "children");

    let tree = new Tree();
    for (let depth = 0; depth < 40; depth++) {
      const parent = new Tree();
      parent.children = [tree];
      tree = parent;
    }
    const encoded = AsnSerializer.serialize(tree);
    expect(serialize(AsnParser.parse(encoded, Tree))).toBe(Buffer.from(encoded).toString("hex"));

    class Node {
      public children: Node[] = [];
    }
    AsnProp({ type: Node, repeated: "sequence", defaultValue: [new Node()] })(Node.prototype, "children");
    expect(serialize(new Node())).toBe("30023000");
  });

  it("compares against the current contents of a mutable default", () => {
    const defaultValue = [1];
    class Model {
      @AsnProp({ type: AsnPropTypes.Integer, repeated: "sequence", defaultValue })
      public items = [1];
    }

    const model = new Model();
    expect(serialize(model)).toBe("3000");
    defaultValue[0] = 2;
    expect(serialize(model)).toBe("30053003020101");
    model.items[0] = 2;
    expect(serialize(model)).toBe("3000");
  });
});
