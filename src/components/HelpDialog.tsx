import { Modal } from './Modal'

export function HelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="帶孩子開一場戲" description="不需要先學操作，選一個角色，直接用手指或滑鼠拖動就好。" onClose={onClose}>
      <div className="help-content">
        <section>
          <h3>在舞台上演戲</h3>
          <ul>
            <li>點選角色，再拖到想要的位置。多個角色可以各自移動。</li>
            <li>「跳一下」和「搖一搖」適合沒有關節的紙偶、塑膠片角色。</li>
            <li>切換「黑色剪影」或調整燈光，近距離觀察皮影的透光與影子。</li>
            <li>「開始演出」會隱藏編輯工具，留下簡單的表演控制。</li>
          </ul>
        </section>
        <section>
          <h3>鍵盤也能表演</h3>
          <dl className="keyboard-list">
            <div><dt>方向鍵</dt><dd>移動選取的角色</dd></div>
            <div><dt>Shift + 方向鍵</dt><dd>小幅移動</dd></div>
            <div><dt>＋ / −</dt><dd>放大 / 縮小</dd></div>
            <div><dt>R / Shift + R</dt><dd>向右 / 向左旋轉</dd></div>
            <div><dt>F</dt><dd>翻面</dd></div>
            <div><dt>J / W</dt><dd>跳躍 / 搖晃</dd></div>
            <div><dt>Ctrl / ⌘ + Z</dt><dd>復原上一個舞台動作</dd></div>
            <div><dt>Esc</dt><dd>離開演出或關閉視窗</dd></div>
          </dl>
        </section>
        <section>
          <h3>作品與突發狀況</h3>
          <ul>
            <li>原圖和去背結果只存在這台電腦。剛加入作品時，請等「作品已存在這台電腦」出現再關閉。</li>
            <li>去背不理想時，可用「補回」畫筆、「框選移除」、「點背景取色」或「裁切」修正；每一步都能復原。</li>
            <li>「備份整份作品」會下載包含原圖、去背結果和舞台設定的 JSON 檔；「還原備份」可找回整份作品。</li>
            <li>角色消失在舞台，先到「戲偶」清單按「顯示」，再按「角色回到中間」。</li>
            <li>清除瀏覽器網站資料會移除作品。明天正式使用前，先備份並在本機試演一次。</li>
          </ul>
        </section>
      </div>
      <div className="modal-footer">
        <button className="button button--primary" type="button" onClick={onClose}>知道了，開始玩</button>
      </div>
    </Modal>
  )
}
