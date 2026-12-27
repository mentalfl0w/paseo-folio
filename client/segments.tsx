import {uiSize} from "./visual";
import React from "react";
import { Pressable, Text, View } from "react-native";
import type { PluginScreenProps } from "@getpaseo/plugin/client";
export function Segments({
  theme, labels,
  index,
  pick,
  c,
  wide = false,
}: {
  theme: PluginScreenProps["theme"]; labels: string[];
  index: number;
  pick: (i: number) => void;
  c: PluginScreenProps["theme"]["colors"];
  wide?: boolean;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        backgroundColor: c.surface2,
        padding: 3,
        borderRadius: 9,
        gap: 2,
      }}
    >
      {labels.map((label, i) => (
        <Pressable
          key={label}
          accessibilityRole="button"
          accessibilityState={{ selected: i === index }}
          onPress={() => pick(i)}
          style={{
            flex: wide ? 1 : undefined,
            paddingVertical: 7,
            paddingHorizontal: 11,
            borderRadius: 7,
            backgroundColor: i === index ? c.surface0 : "transparent",
            alignItems: "center",
          }}
        >
          <Text
            style={{
              fontSize:uiSize(theme,13),
              fontWeight: i === index ? "600" : "400",
              color: i === index ? c.foreground : c.foregroundMuted,
            }}
          >
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
