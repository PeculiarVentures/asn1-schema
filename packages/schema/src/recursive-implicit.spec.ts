import { Integer, type Sequence } from "asn1js";
import { describe, expect, it, vi } from "vitest";
import { AsnChoiceType, AsnParser, AsnProp, AsnPropTypes, AsnSchemaValidationError, AsnSerializer, AsnType, AsnTypeTypes } from "./index";
import { schemaStorage } from "./storage";

function serialize(value: unknown): string {
  return Buffer.from(AsnSerializer.serialize(value)).toString("hex");
}

class Fields {
  @AsnProp({ type: AsnPropTypes.Integer })
  public value = 0;

  public flag = false;
}

class Recursive extends Fields {
  public static defaultChild?: Recursive;
  public child = Recursive.defaultChild;
}

class Left extends Fields {
  public static defaultChild?: Right;
  public child = Left.defaultChild;
}

class Right extends Fields {
  public static defaultChild?: Left;
  public child = Right.defaultChild;
}

const recursiveDefault = Object.assign(new Recursive(), { value: 1, flag: true });
const leftDefault = Object.assign(new Left(), { value: 1, flag: true });
const rightDefault = Object.assign(new Right(), { value: 1, flag: true });
Recursive.defaultChild = recursiveDefault;
Left.defaultChild = rightDefault;
Right.defaultChild = leftDefault;

AsnProp({ type: Recursive, context: 0, implicit: true, defaultValue: recursiveDefault })(Recursive.prototype, "child");
AsnProp({ type: Right, context: 0, implicit: true, defaultValue: rightDefault })(Left.prototype, "child");
AsnProp({ type: Left, context: 0, implicit: true, defaultValue: leftDefault })(Right.prototype, "child");
for (const Model of [Recursive, Left, Right]) {
  AsnProp({ type: AsnPropTypes.Boolean })(Model.prototype, "flag");
}

describe.each([
  { Model: Recursive, defaultChild: recursiveDefault, Nested: Recursive },
  { Model: Left, defaultChild: rightDefault, Nested: Right },
])("$Model.name with an IMPLICIT DEFAULT child", ({ Model, defaultChild, Nested }) => {
  it.each([
    ["omitted", "30060201040101ff", [], "30060201040101ff"],
    ["present and equal", "300e020104a0060201010101ff0101ff", [1], "30060201040101ff"],
    ["present and different", "300e020104a0060201020101ff0101ff", [2], "300e020104a0060201020101ff0101ff"],
    ["three levels deep", "301e020104a016020103a00e020102a0060201050101ff0101ff0101ff0101ff", [3, 2, 5], "301e020104a016020103a00e020102a0060201050101ff0101ff0101ff0101ff"],
  ] as const)("round trips a child that is %s", (_name, input, values, output) => {
    const node = AsnParser.parse(Buffer.from(input, "hex"), Model);
    expect(node.value).toBe(4);
    let current = node;
    for (const [index, value] of values.entries()) {
      expect(current.flag).toBe(true);
      expect(current.child).toBeInstanceOf(index % 2 === 0 ? Nested : Model);
      current = current.child!;
      expect(current.value).toBe(value);
    }
    expect(current.flag).toBe(true);
    expect(current.child).toBe(current.constructor === Model ? defaultChild : leftDefault);
    expect(serialize(node)).toBe(output);
  });

  it.each([
    ["a wrong field type", 1, "300e020104a0060401020101ff0101ff"],
    ["a missing field", 1, "300b020104a0030201020101ff"],
    ["an extra field before the BOOLEAN", 1, "3010020104a00802010205000101ff0101ff"],
    ["a wrong field type", 3, "301e020104a016020103a00e020102a0060401020101ff0101ff0101ff0101ff"],
    ["a missing field", 3, "301b020104a013020103a00b020102a0030201020101ff0101ff0101ff"],
    ["an extra field before the BOOLEAN", 3, "3020020104a018020103a010020102a00802010205000101ff0101ff0101ff0101ff"],
  ])("rejects %s at level %i", (_name, _level, input) => {
    expect(() => AsnParser.parse(Buffer.from(input, "hex"), Model)).toThrow(AsnSchemaValidationError);
  });
});

it.each([
  ["IMPLICIT", { context: 0, implicit: true }, "3008020101a003020102"],
  ["EXPLICIT", { context: 0 }, "300a020101a0053003020102"],
  ["IMPLICIT repeated", { context: 0, implicit: true, repeated: "sequence" }, "300a020101a0053003020102"],
  ["EXPLICIT repeated", { context: 0, repeated: "sequence" }, "300c020101a00730053003020102"],
] as const)("round trips a recursive %s OPTIONAL child", (_name, options, hex) => {
  class OptionalNode {
    @AsnProp({ type: AsnPropTypes.Integer })
    public value = 0;

    public child?: OptionalNode | OptionalNode[];
  }
  AsnProp({ type: OptionalNode, optional: true, ...options })(OptionalNode.prototype, "child");

  const node = AsnParser.parse(Buffer.from(hex, "hex"), OptionalNode);
  expect(node).toEqual({ value: 1, child: "repeated" in options ? [{ value: 2 }] : { value: 2 } });
  expect(serialize(node)).toBe(hex);
});

it("round trips a recursive SET with an IMPLICIT child", () => {
  @AsnType({ type: AsnTypeTypes.Set })
  class SetNode {
    @AsnProp({ type: AsnPropTypes.Integer })
    public value = 0;

    public child?: SetNode;
  }
  AsnProp({ type: SetNode, context: 0, implicit: true, optional: true })(SetNode.prototype, "child");

  const hex = "3108020101a003020102";
  const node = AsnParser.parse(Buffer.from(hex, "hex"), SetNode);
  expect(node.child).toBeInstanceOf(SetNode);
  expect(node.child?.value).toBe(2);
  expect(serialize(node)).toBe(hex);
});

it("round trips an inherited recursive field", () => {
  class Parent {
    @AsnProp({ type: AsnPropTypes.Integer })
    public value = 0;

    public child?: Parent;
  }
  AsnProp({ type: Parent, context: 0, implicit: true, optional: true })(Parent.prototype, "child");

  class Derived extends Parent {
    @AsnProp({ type: AsnPropTypes.Boolean })
    public flag = false;
  }

  const hex = "300b020101a0030201020101ff";
  const node = AsnParser.parse(Buffer.from(hex, "hex"), Derived);
  expect(node.child).toBeInstanceOf(Parent);
  expect(node.child?.value).toBe(2);
  expect(node.flag).toBe(true);
  expect(serialize(node)).toBe(hex);
});

it("round trips a CHOICE with an IMPLICIT alternative of a recursive type", () => {
  class Node {
    @AsnProp({ type: AsnPropTypes.Integer })
    public value = 0;

    public next?: Node;
  }
  AsnProp({ type: Node, context: 0, implicit: true, optional: true })(Node.prototype, "next");

  @AsnChoiceType()
  class Choice {
    @AsnProp({ type: AsnPropTypes.Null })
    public none?: null;

    @AsnProp({ type: Node, context: 1, implicit: true })
    public node?: Node;
  }

  const hex = "a108020101a003020102";
  const choice = AsnParser.parse(Buffer.from(hex, "hex"), Choice);
  expect(choice.node?.next).toBeInstanceOf(Node);
  expect(choice.node?.next?.value).toBe(2);
  expect(serialize(choice)).toBe(hex);
});

it("expands both sibling fields of the same non-recursive type", () => {
  class Leaf {
    @AsnProp({ type: AsnPropTypes.Integer })
    public value = 0;
  }

  class Pair {
    @AsnProp({ type: Leaf, context: 0, implicit: true })
    public first = new Leaf();

    @AsnProp({ type: Leaf, context: 1, implicit: true })
    public second = new Leaf();
  }

  const schema = schemaStorage.create(Pair, true);
  expect(schema).toMatchObject({
    valueBlock: {
      value: ["first", "second"].map((name) => ({ name, valueBlock: { value: [{ idBlock: { tagClass: 1, tagNumber: 2 } }] } })),
    },
  });

  const hex = "300aa003020101a103020102";
  const pair = AsnParser.parse(Buffer.from(hex, "hex"), Pair);
  expect(pair.first.value).toBe(1);
  expect(pair.second.value).toBe(2);
  expect(serialize(pair)).toBe(hex);
});

it("uses linear schema lookups for an acyclic chain", () => {
  const [short, long] = [64, 128].map((length) => {
    const types = Array.from({ length }, () => class {});
    for (const [index, type] of types.entries()) {
      AsnProp({ type: AsnPropTypes.Integer })(type.prototype, "value");
      const child = types[index + 1];
      if (child) {
        AsnProp({ type: child, context: 0, implicit: true, optional: true })(type.prototype, "child");
      }
    }

    const get = vi.spyOn(schemaStorage, "get");
    try {
      schemaStorage.create(types[0], true);
      return get.mock.calls.length;
    } finally {
      get.mockRestore();
    }
  });

  expect(long).toBeLessThanOrEqual(2 * short + 8);
});

it("expands a type leading into a cycle and matches the cycle members by tag", () => {
  class Branch {
    @AsnProp({ type: AsnPropTypes.Integer })
    public value = 0;

    @AsnProp({ type: Left, context: 0, implicit: true, optional: true })
    public left?: Left;

    @AsnProp({ type: Right, context: 1, implicit: true, optional: true })
    public right?: Right;
  }

  class Root {
    @AsnProp({ type: Branch, context: 2, implicit: true, optional: true })
    public branch?: Branch;
  }

  expect(schemaStorage.create(Root, true)).toMatchObject({
    valueBlock: {
      value: [
        {
          idBlock: { tagClass: 3, tagNumber: 2 },
          valueBlock: {
            value: [
              { idBlock: { tagClass: 1, tagNumber: 2 } },
              { idBlock: { tagClass: 3, tagNumber: 0 }, valueBlock: { value: [] } },
              { idBlock: { tagClass: 3, tagNumber: 1 }, valueBlock: { value: [] } },
            ],
          },
        },
      ],
    },
  });
});

it("does not need the schemas of all types which a recursive child refers to", () => {
  class Undecorated {}

  class Node {
    @AsnProp({ type: AsnPropTypes.Integer })
    public value = 0;

    public next?: Node;

    @AsnProp({ type: Undecorated, context: 1, implicit: true, optional: true })
    public extra?: Undecorated;
  }
  AsnProp({ type: Node, context: 0, implicit: true, optional: true })(Node.prototype, "next");

  class Root {
    @AsnProp({ type: Node, context: 0, implicit: true, optional: true })
    public node?: Node;
  }

  expect(AsnParser.parse(Buffer.from("3000", "hex"), Root).node).toBeUndefined();
});

it("checks for recursion again when a schema has changed", () => {
  class Child {}

  class Node {
    @AsnProp({ type: AsnPropTypes.Integer })
    public value = 0;
  }
  AsnProp({ type: Node, context: 0, implicit: true, optional: true })(Child.prototype, "node");

  class Root {
    @AsnProp({ type: Child, context: 0, implicit: true, optional: true })
    public child?: Child;
  }

  const createChild = () => (schemaStorage.create(Root, true) as Sequence).valueBlock.value[0];
  expect(createChild()).toMatchObject({ valueBlock: { value: [{ idBlock: { tagNumber: 0 } }] } });
  AsnProp({ type: Child, context: 1, implicit: true, optional: true })(Node.prototype, "child");
  expect(createChild()).toMatchObject({ valueBlock: { value: [] } });
});

it("does not share the results with a schema created by a converter", () => {
  class Child {}

  class Node {
    @AsnProp({ type: AsnPropTypes.Integer })
    public value = 0;
  }
  AsnProp({ type: Node, context: 0, implicit: true, optional: true })(Child.prototype, "node");

  class Other {
    @AsnProp({ type: Child, context: 0, implicit: true, optional: true })
    public child?: Child;
  }

  let other: Sequence | undefined;
  class Converter {
    public toSchema(name: string): Integer {
      AsnProp({ type: Child, context: 1, implicit: true, optional: true })(Node.prototype, "child");
      other = schemaStorage.create(Other, true) as Sequence;
      return new Integer({ name });
    }

    public fromASN(): this {
      return this;
    }

    public toASN(): Integer {
      return new Integer();
    }
  }

  class Root {
    @AsnProp({ type: Child, context: 0, implicit: true, optional: true })
    public child?: Child;

    @AsnProp({ type: Converter })
    public converter = new Converter();
  }

  schemaStorage.create(Root, true);
  expect(other?.valueBlock.value[0]).toMatchObject({ valueBlock: { value: [] } });
});

it("does not expand types which refer to each other", () => {
  const types = Array.from({ length: 12 }, () => class {});
  for (const type of types) {
    for (const [context, child] of types.entries()) {
      AsnProp({ type: child, context, implicit: true, optional: true })(type.prototype, `field${context}`);
    }
  }

  const create = vi.spyOn(schemaStorage, "create");
  try {
    schemaStorage.cache(types[0]);
    expect(create).toHaveBeenCalledTimes(1);
  } finally {
    create.mockRestore();
  }
});
