import { describe, expect, it } from "vitest";
import { IpConverter } from "./ip_converter";

describe("IpConverter", () => {
  describe("toString", () => {
    it("converts IPv4 address", () => {
      const input = new Uint8Array([192, 168, 0, 1]).buffer;
      expect(IpConverter.toString(input)).toBe("192.168.0.1");
    });

    it("converts IPv6 address", () => {
      const input = new Uint8Array([0x20, 0x01, 0x0d, 0xb8, 0x85, 0xa3, 0x00, 0x00, 0x00, 0x00, 0x8a, 0x2e, 0x03, 0x70, 0x73, 0x34]).buffer;
      expect(IpConverter.toString(input)).toBe("2001:db8:85a3::8a2e:370:7334");
    });

    it("converts IPv4 with netmask", () => {
      const input = new Uint8Array([
        192,
        168,
        0,
        0, // IP
        255,
        255,
        255,
        0, // Mask
      ]).buffer;
      expect(IpConverter.toString(input)).toBe("192.168.0.0/24");
    });

    it("converts IPv4 with different netmask", () => {
      const input = new Uint8Array([
        10,
        24,
        0,
        0, // IP
        255,
        255,
        248,
        0, // Mask
      ]).buffer;
      expect(IpConverter.toString(input)).toBe("10.24.0.0/21");
    });

    it("converts IPv6 with netmask", () => {
      const input = new Uint8Array([
        0x20, 0x01, 0x0d, 0xb8, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      ]).buffer;
      expect(IpConverter.toString(input)).toBe("2001:db8::/64");
    });

    it("handles special case IPv4 0.0.0.0/0", () => {
      const input = new Uint8Array(8).buffer; // All zeros, 8 bytes for IPv4
      expect(IpConverter.toString(input)).toBe("0.0.0.0/0");
    });

    it("handles special case IPv6 ::/0", () => {
      const input = new Uint8Array(32).buffer; // All zeros, 32 bytes for IPv6
      expect(IpConverter.toString(input)).toBe("::/0");
    });
  });

  describe("fromString", () => {
    it("parses IPv4 address", () => {
      const result = IpConverter.fromString("192.168.0.1");
      expect(Array.from(new Uint8Array(result))).toStrictEqual([192, 168, 0, 1]);
    });

    it("parses IPv6 address", () => {
      const result = IpConverter.fromString("2001:db8:85a3::8a2e:370:7334");
      expect(Array.from(new Uint8Array(result))).toStrictEqual([0x20, 0x01, 0x0d, 0xb8, 0x85, 0xa3, 0x00, 0x00, 0x00, 0x00, 0x8a, 0x2e, 0x03, 0x70, 0x73, 0x34]);
    });

    it("parses IPv4 CIDR notation", () => {
      const result = IpConverter.fromString("192.168.0.0/24");
      expect(Array.from(new Uint8Array(result))).toStrictEqual([
        192,
        168,
        0,
        0, // IP
        255,
        255,
        255,
        0, // Mask
      ]);
    });

    it("parses IPv6 CIDR notation", () => {
      const result = IpConverter.fromString("2001:db8::/64");
      const expected = new Uint8Array(32);
      expected.set([0x20, 0x01, 0x0d, 0xb8], 0);
      expected.set([0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff], 16);
      expect(Array.from(new Uint8Array(result))).toStrictEqual(Array.from(expected));
    });

    it("parses IPv4 with CIDR notation", () => {
      const result = IpConverter.fromString("192.168.0.0/24");
      expect(Array.from(new Uint8Array(result))).toStrictEqual([
        192,
        168,
        0,
        0, // IP
        255,
        255,
        255,
        0, // Mask
      ]);
    });

    it("parses IPv4 with non-standard CIDR", () => {
      const result = IpConverter.fromString("10.24.0.0/21");
      expect(Array.from(new Uint8Array(result))).toStrictEqual([
        10,
        24,
        0,
        0, // IP
        255,
        255,
        248,
        0, // Mask
      ]);
    });

    it.each([
      ["::ffff:1.2.3.4", "00000000000000000000ffff01020304"],
      ["64:ff9b::192.0.2.33", "0064ff9b0000000000000000c0000221"],
      ["1:2:3:4:5:6:7.8.9.10", "0001000200030004000500060708090a"],
      ["::ffff:10.0.0.0/104", "00000000000000000000ffff0a000000ffffffffffffffffffffffffff000000"],
    ])("parses IPv6 address with embedded IPv4 %s", (text, expected) => {
      expect(Buffer.from(IpConverter.fromString(text)).toString("hex")).toBe(expected);
    });

    it.each(["fe80::1%eth0", "1::2zz", "1::12345", "1:2:3:4::5:6:7:8", "1::-1", "::ffff:1.2.3", "::ffff:1.2.3.256", "::1.2.3.4:5", "10.0.0.0/", "10.0.0.0/8x", "10.0.0.0/8/8", "2001:db8::/32x"])(
      "throws on malformed address %s",
      (text) => {
        expect(() => IpConverter.fromString(text)).toThrow();
      },
    );

    it("throws on invalid IP", () => {
      expect(() => {
        IpConverter.fromString("invalid");
      }).toThrow();
    });

    it("throws on invalid CIDR", () => {
      expect(() => {
        IpConverter.fromString("192.168.0.0/33");
      }).toThrow();
    });
  });
});
