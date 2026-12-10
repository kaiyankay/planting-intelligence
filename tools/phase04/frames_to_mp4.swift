// Frames (PNG, all of one size) -> an H.264 .mp4, with the system's own encoder (no extra tool needed on macOS).
//     swift tools/phase04/frames_to_mp4.swift <frames folder> <out.mp4> [frames per second]
import AVFoundation
import AppKit
let a = CommandLine.arguments, dir = a[1], out = URL(fileURLWithPath: a[2]), fps = Int32(a.count > 3 ? Int(a[3])! : 10)
let files = try FileManager.default.contentsOfDirectory(atPath: dir).filter { $0.hasSuffix(".png") }.sorted()
guard let first = NSImage(contentsOfFile: dir + "/" + files[0]), let cg0 = first.cgImage(forProposedRect: nil, context: nil, hints: nil) else { fatalError("no frame") }
let W = cg0.width - cg0.width % 2, H = cg0.height - cg0.height % 2
try? FileManager.default.removeItem(at: out)
let writer = try AVAssetWriter(outputURL: out, fileType: .mp4)
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: W, AVVideoHeightKey: H, AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 2_600_000]])
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32ARGB, kCVPixelBufferWidthKey as String: W, kCVPixelBufferHeightKey as String: H])
writer.add(input); writer.startWriting(); writer.startSession(atSourceTime: .zero)
var n: Int64 = 0
for f in files {
  autoreleasepool {
    guard let img = NSImage(contentsOfFile: dir + "/" + f), let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else { return }
    var pb: CVPixelBuffer?; CVPixelBufferPoolCreatePixelBuffer(nil, adaptor.pixelBufferPool!, &pb); guard let buf = pb else { return }
    CVPixelBufferLockBaseAddress(buf, []); let ctx = CGContext(data: CVPixelBufferGetBaseAddress(buf), width: W, height: H, bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(buf), space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue)!
    ctx.draw(cg, in: CGRect(x: 0, y: 0, width: W, height: H)); CVPixelBufferUnlockBaseAddress(buf, [])
    while !input.isReadyForMoreMediaData { usleep(2000) }
    adaptor.append(buf, withPresentationTime: CMTime(value: n, timescale: fps)); n += 1
  }
}
input.markAsFinished(); let sem = DispatchSemaphore(value: 0); writer.finishWriting { sem.signal() }; sem.wait()
print("\(n) frames -> \(out.path)  \(W) x \(H), \(fps) fps, \(n / Int64(fps)) s")
