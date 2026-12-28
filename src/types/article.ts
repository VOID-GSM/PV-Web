export interface Article {
  id: string;
  title: string;
  activity: string;
  round: string;
  tags: string[];
  date: string;
  author: string;
  // 작성자 회원 번호 (내 글인지 확인할 때 쓴다. 모르면 없음)
  authorId?: number;
  commentsCount: number;
  content: string;
  feedbackOption: "common" | "all" | "custom" | "none";
  selectedMember?: string;
}
