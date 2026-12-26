import { describe, expect, it } from "vite-plus/test";
import { cleanChineseAsrText, removeSpeechFillerWords } from "./fillerWords.ts";

describe("removeSpeechFillerWords (Chinese rule engine)", () => {
  it("collapses repeated backchannels, stutters, and pause-guarded fillers", () => {
    expect(removeSpeechFillerWords("对，对，对，对，对。但你这个有点短，你要首先呢？", "zh")).toBe(
      "对。但你这个有点短，你要首先呢？",
    );

    expect(
      removeSpeechFillerWords(
        "嗯，啊，啊，啊！那个，我们现、现在，怎么说呢，这、这其实对了，对了，对。",
        "zh",
      ),
    ).toBe("我们现在，这其实对了。");

    expect(removeSpeechFillerWords("我们看那个方案，就是说，呃，整体效果很好。", "auto")).toBe(
      "我们看那个方案，整体效果很好。",
    );

    expect(removeSpeechFillerWords("包括清理一下本地嘅诶开发环境", "zh")).toBe(
      "包括清理一下本地嘅开发环境",
    );
    expect(removeSpeechFillerWords("诶，我们现、现在开始", "auto")).toBe("我们现在开始");
    expect(removeSpeechFillerWords("这个，誒，很好", "yue")).toBe("这个，很好");
    expect(removeSpeechFillerWords("诶", "zh")).toBe("诶");
  });

  it("protects valid AA, AABB, ABAB reduplications and 对对联/对对碰", () => {
    expect(
      removeSpeechFillerWords(
        "大家慢慢看看，试试讨论讨论，零零散散、完完全全，还有对对联和对对碰。",
        "zh",
      ),
    ).toBe("大家慢慢看看，试试讨论讨论，零零散散、完完全全，还有对对联和对对碰。");
  });

  it("merges spelled acronyms, normalizes CJK-Latin spacing, and applies conservative ITN", () => {
    expect(
      removeSpeechFillerWords(
        "全全原子的M D和F P 16，跑六百度，零点五，百分之七十二点五，Type 二，一定第一时间完成。",
        "zh",
      ),
    ).toBe("全原子的 MD 和 FP16，跑600度，0.5，72.5%，Type 2，一定第一时间完成。");
    expect(removeSpeechFillerWords("我用T三code和T 三 code写代码", "zh")).toBe(
      "我用 T3code 和 T3code 写代码",
    );
  });

  it("preserves correctionCue in both English and Chinese", () => {
    expect(removeSpeechFillerWords("Make it red, um, blue.", "en", "um")).toBe(
      "Make it red, um, blue.",
    );
    expect(removeSpeechFillerWords("不对，不对，改成蓝色。", "zh", "不对")).toBe(
      "不对，不对，改成蓝色。",
    );
    expect(removeSpeechFillerWords("这个，um，改成蓝色。", "zh", "um")).toBe(
      "这个，um，改成蓝色。",
    );
  });

  it("strips control tags and runaway repetition loops", () => {
    expect(cleanChineseAsrText("<|zh|>very, very, very, very, very, very, very, very")).toBe("");
    expect(cleanChineseAsrText("<|zh|>哈哈哈哈哈")).toBe("哈哈");
  });
});
