import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles.css";

// 앱 진입점.
// ReactDOM.createRoot를 사용해 최신 렌더러 경로로 앱을 부팅한다.
ReactDOM.createRoot(document.getElementById("app")!).render(<App />);
