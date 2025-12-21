import Foundation

enum Logger {
    static func info(_ message: String) {
        output(level: "info", message: message)
    }
    
    static func error(_ message: String) {
        output(level: "error", message: message)
    }
    
    static func debug(_ message: String) {
        output(level: "debug", message: message)
    }
    
    private static func output(level: String, message: String) {
        let timestamp = Date().timeIntervalSince1970
        let json = "{\"type\":\"log\",\"level\":\"\(level)\",\"message\":\"\(escapeJson(message))\",\"timestamp\":\(timestamp)}"
        FileHandle.standardError.write("\(json)\n".data(using: .utf8)!)
    }
    
    private static func escapeJson(_ string: String) -> String {
        string
            .replacingOccurrences(of: "\\", with: "\\\\")
            .replacingOccurrences(of: "\"", with: "\\\"")
            .replacingOccurrences(of: "\n", with: "\\n")
            .replacingOccurrences(of: "\r", with: "\\r")
            .replacingOccurrences(of: "\t", with: "\\t")
    }
}
